import pool from '../config/database';
import logger from '../utils/logger';

export interface SearchResult {
  folders: Array<{
    id: string;
    name: string;
    description?: string;
    path: string;
    depth: number;
    parentId?: string;
    mediaCount: number;
    subfolderCount: number;
  }>;
  media: Array<{
    id: string;
    type: 'image' | 'video';
    title: string;
    description?: string;
    originalFilename?: string;
    filePath: string;
    thumbnailPath?: string;
    folderId?: string;
    folderName?: string;
    tags: string[];
    createdAt: string;
  }>;
  tags: Array<{
    id: string;
    name: string;
    mediaCount: number;
  }>;
  total: number;
}

export interface SearchOptions {
  query: string;
  types?: ('folder' | 'media' | 'tag')[];
  folderId?: string;
  mediaType?: 'image' | 'video';
  limit?: number;
  offset?: number;
}

export class SearchService {
  /**
   * Comprehensive search across folders, media, tags, and metadata
   */
  async search(options: SearchOptions): Promise<SearchResult> {
    const { query, types = ['folder', 'media', 'tag'], folderId, mediaType, limit = 50, offset = 0 } = options;

    if (!query || query.trim().length === 0) {
      return {
        folders: [],
        media: [],
        tags: [],
        total: 0,
      };
    }

    const searchTerm = `%${query.trim()}%`;
    const results: SearchResult = {
      folders: [],
      media: [],
      tags: [],
      total: 0,
    };

    try {
      // Search folders
      if (types.includes('folder')) {
        const folderResults = await this.searchFolders(searchTerm, folderId, limit, offset);
        results.folders = folderResults;
      }

      // Search media
      if (types.includes('media')) {
        const mediaResults = await this.searchMedia(searchTerm, folderId, mediaType, limit, offset);
        results.media = mediaResults;
      }

      // Search tags
      if (types.includes('tag')) {
        const tagResults = await this.searchTags(searchTerm, limit, offset);
        results.tags = tagResults;
      }

      // Calculate total
      results.total = results.folders.length + results.media.length + results.tags.length;

      return results;
    } catch (error) {
      logger.error('Search error:', error);
      throw error;
    }
  }

  /**
   * Search folders by name and description
   */
  private async searchFolders(
    searchTerm: string,
    parentFolderId?: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<SearchResult['folders']> {
    try {
      // Check if is_deleted column exists
      const columnCheck = await pool.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'folders' AND column_name = 'is_deleted'
      `);
      const hasIsDeletedColumn = columnCheck.rows.length > 0;

      const whereClause = hasIsDeletedColumn
        ? `WHERE (f.is_deleted = false OR f.is_deleted IS NULL) 
             AND (f.name ILIKE $1 OR f.description ILIKE $1)`
        : `WHERE (f.name ILIKE $1 OR f.description ILIKE $1)`;

      const parentFilter = parentFolderId ? `AND f.parent_id = $2` : '';
      const params: any[] = parentFolderId ? [searchTerm, parentFolderId] : [searchTerm];

      const query = `
        SELECT 
          f.id,
          f.name,
          f.description,
          f.path,
          f.depth,
          f.parent_id as "parentId",
          COALESCE((
            SELECT COUNT(*)::int
            FROM folder_media fm
            WHERE fm.folder_id = f.id
          ), 0) as "mediaCount",
          COALESCE((
            SELECT COUNT(*)::int
            FROM folders sf
            WHERE sf.parent_id = f.id ${hasIsDeletedColumn ? 'AND (sf.is_deleted = false OR sf.is_deleted IS NULL)' : ''}
          ), 0) as "subfolderCount"
        FROM folders f
        ${whereClause}
        ${parentFilter}
        ORDER BY 
          CASE 
            WHEN f.name ILIKE $1 THEN 1
            WHEN f.description ILIKE $1 THEN 2
            ELSE 3
          END,
          f.name ASC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `;

      params.push(limit, offset);
      const result = await pool.query(query, params);

      return result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        path: row.path,
        depth: row.depth,
        parentId: row.parentId,
        mediaCount: row.mediaCount || 0,
        subfolderCount: row.subfolderCount || 0,
      }));
    } catch (error) {
      logger.error('Error searching folders:', error);
      throw error;
    }
  }

  /**
   * Search media by title, description, filename, tags, and EXIF metadata
   */
  private async searchMedia(
    searchTerm: string,
    folderId?: string,
    mediaType?: 'image' | 'video',
    limit: number = 50,
    offset: number = 0
  ): Promise<SearchResult['media']> {
    try {
      // Check if is_deleted column exists
      const mediaColumnCheck = await pool.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'media_content' AND column_name = 'is_deleted'
      `);
      const hasMediaIsDeletedColumn = mediaColumnCheck.rows.length > 0;

      // Check if exif_data column exists
      const exifColumnCheck = await pool.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'media_content' AND column_name = 'exif_data'
      `);
      const hasExifColumn = exifColumnCheck.rows.length > 0;

      const whereConditions: string[] = [];
      const params: any[] = [searchTerm];
      let paramCount = 1;

      // Base conditions
      if (hasMediaIsDeletedColumn) {
        whereConditions.push(`(m.is_deleted = false OR m.is_deleted IS NULL)`);
      }

      // Search in title, description, original_filename
      whereConditions.push(
        `(m.title ILIKE $${paramCount} OR m.description ILIKE $${paramCount} OR m.original_filename ILIKE $${paramCount})`
      );
      paramCount++;

      // Search in EXIF data if column exists
      if (hasExifColumn) {
        whereConditions.push(
          `OR (m.exif_data::text ILIKE $${paramCount - 1})`
        );
      }

      // Filter by media type
      if (mediaType) {
        whereConditions.push(`m.type = $${paramCount}`);
        params.push(mediaType);
        paramCount++;
      }

      // Filter by folder
      if (folderId) {
        whereConditions.push(`EXISTS (
          SELECT 1 FROM folder_media fm 
          WHERE fm.media_id = m.id AND fm.folder_id = $${paramCount}
        )`);
        params.push(folderId);
        paramCount++;
      }

      const whereClause = whereConditions.join(' AND ');

      const query = `
        SELECT DISTINCT
          m.id,
          m.type,
          m.title,
          m.description,
          m.original_filename as "originalFilename",
          m.file_path as "filePath",
          m.thumbnail_path as "thumbnailPath",
          m.created_at as "createdAt",
          (
            SELECT f.id
            FROM folder_media fm
            JOIN folders f ON fm.folder_id = f.id
            WHERE fm.media_id = m.id
            LIMIT 1
          ) as "folderId",
          (
            SELECT f.name
            FROM folder_media fm
            JOIN folders f ON fm.folder_id = f.id
            WHERE fm.media_id = m.id
            LIMIT 1
          ) as "folderName",
          COALESCE((
            SELECT array_agg(t.name)
            FROM media_tags mt
            JOIN tags t ON mt.tag_id = t.id
            WHERE mt.media_id = m.id
          ), ARRAY[]::text[]) as tags
        FROM media_content m
        WHERE ${whereClause}
        ORDER BY 
          CASE 
            WHEN m.title ILIKE $1 THEN 1
            WHEN m.original_filename ILIKE $1 THEN 2
            WHEN m.description ILIKE $1 THEN 3
            ELSE 4
          END,
          m.created_at DESC
        LIMIT $${paramCount} OFFSET $${paramCount + 1}
      `;

      params.push(limit, offset);
      const result = await pool.query(query, params);

      return result.rows.map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        description: row.description,
        originalFilename: row.originalFilename,
        filePath: row.filePath,
        thumbnailPath: row.thumbnailPath,
        folderId: row.folderId,
        folderName: row.folderName,
        tags: row.tags || [],
        createdAt: row.createdAt,
      }));
    } catch (error) {
      logger.error('Error searching media:', error);
      throw error;
    }
  }

  /**
   * Search tags by name
   */
  private async searchTags(searchTerm: string, limit: number = 50, offset: number = 0): Promise<SearchResult['tags']> {
    try {
      const query = `
        SELECT 
          t.id,
          t.name,
          COUNT(DISTINCT mt.media_id)::int as "mediaCount"
        FROM tags t
        LEFT JOIN media_tags mt ON t.id = mt.tag_id
        WHERE t.name ILIKE $1
        GROUP BY t.id, t.name
        ORDER BY 
          CASE 
            WHEN t.name ILIKE $1 THEN 1
            ELSE 2
          END,
          "mediaCount" DESC,
          t.name ASC
        LIMIT $2 OFFSET $3
      `;

      const result = await pool.query(query, [searchTerm, limit, offset]);

      return result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        mediaCount: row.mediaCount || 0,
      }));
    } catch (error) {
      logger.error('Error searching tags:', error);
      throw error;
    }
  }
}

export default new SearchService();

