import pool from '../config/database';
import logger from '../utils/logger';
import { getCached, generateCacheKey, CACHE_TTL, __DEV__ } from '../utils/cacheHelper';

export interface MediaContent {
  id: string;
  type: 'image' | 'video';
  title: string;
  description?: string;
  originalFilename?: string;
  fullResPath: string; // Full resolution image (original format preserved, or JPEG 100% quality if conversion needed)
  thumbnailPath?: string;
  lowQualityPath?: string; // Low quality image (40% JPEG quality, same dimensions as original)
  hlsPlaylistPath?: string;
  duration?: number;
  fileSize: number;
  width?: number;
  height?: number;
  mimeType: string;
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  processingError?: string;
  viewCount: number;
  likeCount: number;
  dislikeCount: number;
  isPremium: boolean;
  isLikedByUser?: boolean; // CRITICAL FIX: Include user's like status
  uploadDate: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateMediaParams {
  type: 'image' | 'video';
  title: string;
  description?: string;
  originalFilename: string;
  fullResPath: string; // Full resolution image (original format preserved, or JPEG 100% quality if conversion needed)
  thumbnailPath?: string;
  lowQualityPath?: string; // Low quality image (40% JPEG quality, same dimensions as original)
  hlsPlaylistPath?: string;
  duration?: number;
  fileSize: number;
  width?: number;
  height?: number;
  mimeType: string;
  isPremium?: boolean;
}

export interface UpdateMediaParams {
  title?: string;
  description?: string;
  processingStatus?: 'pending' | 'processing' | 'completed' | 'failed';
  processingError?: string;
  thumbnailPath?: string;
  hlsPlaylistPath?: string;
  isPremium?: boolean;
}

export interface MediaFilters {
  type?: 'image' | 'video';
  isPremium?: boolean;
  categoryId?: string;
  tagId?: string;
  search?: string;
  excludeInFolders?: boolean; // If true, exclude images that are in folders (for Home screen)
  folderId?: string; // If provided, only show images in this folder
}

export async function createMedia(params: CreateMediaParams): Promise<MediaContent> {
  const {
    type,
    title,
    description,
    originalFilename,
    fullResPath,
    thumbnailPath,
    lowQualityPath,
    hlsPlaylistPath,
    duration,
    fileSize,
    width,
    height,
    mimeType,
    isPremium = false,
  } = params;

  try {
    const result = await pool.query(
      `INSERT INTO media_content (
        type, title, description, original_filename, full_res_path,
        thumbnail_path, low_quality_path, hls_playlist_path, duration,
        file_size, width, height, mime_type, is_premium, processing_status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *`,
      [
        type,
        title,
        description,
        originalFilename,
        fullResPath,
        thumbnailPath,
        lowQualityPath,
        hlsPlaylistPath,
        duration,
        fileSize,
        width,
        height,
        mimeType,
        isPremium,
        type === 'video' ? 'pending' : 'completed',
      ]
    );

    logger.info(`✅ Media created: ${result.rows[0].id}`);
    return transformMediaRow(result.rows[0]);
  } catch (error) {
    logger.error('Failed to create media:', error);
    throw error;
  }
}

// Helper function to transform snake_case to camelCase
function transformMediaRow(row: any): MediaContent {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    description: row.description || undefined,
    originalFilename: row.original_filename || undefined,
    fullResPath: row.full_res_path,
    thumbnailPath: row.thumbnail_path || undefined,
    lowQualityPath: row.low_quality_path || undefined,
    hlsPlaylistPath: row.hls_playlist_path || undefined,
    duration: row.duration || undefined,
    fileSize: row.file_size,
    width: row.width || undefined,
    height: row.height || undefined,
    mimeType: row.mime_type,
    processingStatus: row.processing_status || 'completed',
    processingError: row.processing_error || undefined,
    viewCount: row.view_count || 0,
    likeCount: row.like_count || 0,
    dislikeCount: row.dislike_count || 0,
    isPremium: row.is_premium || false,
    isLikedByUser: row.is_liked_by_user === true, // CRITICAL FIX: Explicit boolean check
    uploadDate: row.upload_date || row.created_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findMediaById(id: string): Promise<MediaContent | null> {
  try {
    const result = await pool.query(
      'SELECT * FROM media_content WHERE id = $1',
      [id]
    );
    if (result.rows.length === 0) return null;
    return transformMediaRow(result.rows[0]);
  } catch (error) {
    logger.error('Failed to find media by ID:', error);
    throw error;
  }
}

export async function findAllMedia(
  filters: MediaFilters = {},
  limit: number = 20,
  offset: number = 0,
  sortBy: string = 'upload_date',
  sortOrder: 'ASC' | 'DESC' = 'DESC',
  userId?: string // CRITICAL FIX: Add userId to include user's like status
): Promise<{ media: MediaContent[]; total: number }> {
  // 🚀 CACHE LAYER: Generate cache key WITHOUT userId for shared public cache
  // CRITICAL FIX: Remove userId from cache key to allow cache sharing across users
  // User-specific data (like status) will be added separately after cache lookup
  const cacheKeyParts = [
    'media',
    'list',
    // ❌ REMOVED: userId ? `user:${userId}` : 'public' - causes per-user cache entries
    `page:${Math.floor(offset / limit)}`,
    `limit:${limit}`,
    `sort:${sortBy}:${sortOrder}`,
  ];
  
  // Add filter keys to cache
  if (filters.type) cacheKeyParts.push(`type:${filters.type}`);
  if (filters.isPremium !== undefined) cacheKeyParts.push(`premium:${filters.isPremium}`);
  if (filters.categoryId) cacheKeyParts.push(`cat:${filters.categoryId}`);
  if (filters.tagId) cacheKeyParts.push(`tag:${filters.tagId}`);
  if (filters.search) cacheKeyParts.push(`search:${filters.search.substring(0, 20)}`);
  if (filters.excludeInFolders) cacheKeyParts.push(`excludeInFolders:true`);
  if (filters.folderId) cacheKeyParts.push(`folderId:${filters.folderId}`);
  
  // CRITICAL FIX: Use 'public' cache namespace for all users (shared cache)
  const cacheKey = generateCacheKey('public', cacheKeyParts);
  
  // 🚀 CACHE LAYER: Try cache first, fallback to DB
  const cachedData = await getCached(
    cacheKey,
    async () => {
      // ✅ QUERY WITHOUT user-specific data (cacheable for all users)
      try {
        // CRITICAL FIX: Query WITHOUT is_liked_by_user for caching
        // User-specific data will be added separately after cache lookup
        let query = 'SELECT m.* FROM media_content m';
        
        const params: unknown[] = [];
        // CRITICAL FIX: Don't use userId in query params (removed from query)
        const whereClauses: string[] = [];
        let paramCount = 1; // Start at 1 (no userId in query)

        // Apply filters
        if (filters.type) {
          whereClauses.push(`m.type = $${paramCount++}`);
          params.push(filters.type);
        }

        if (filters.isPremium !== undefined) {
          whereClauses.push(`m.is_premium = $${paramCount++}`);
          params.push(filters.isPremium);
        }

        if (filters.categoryId) {
          query += ' INNER JOIN media_categories mc ON m.id = mc.media_id';
          whereClauses.push(`mc.category_id = $${paramCount++}`);
          params.push(filters.categoryId);
        }

        if (filters.tagId) {
          query += ' INNER JOIN media_tags mt ON m.id = mt.media_id';
          whereClauses.push(`mt.tag_id = $${paramCount++}`);
          params.push(filters.tagId);
        }

        if (filters.search) {
          whereClauses.push(
            `(m.title ILIKE $${paramCount} OR m.description ILIKE $${paramCount})`
          );
          params.push(`%${filters.search}%`);
          paramCount++;
        }

        // Filter by folder (mutually exclusive - folderId takes precedence)
        if (filters.folderId) {
          query += ' INNER JOIN folder_media mf ON m.id = mf.media_id';
          whereClauses.push(`mf.folder_id = $${paramCount++}`);
          params.push(filters.folderId);
        } else if (filters.excludeInFolders) {
          // Exclude images that are in any folder (for Home screen)
          // Show only images that are NOT in any folder
          // Use LEFT JOIN with subquery to avoid duplicate JOINs
          query += ` LEFT JOIN (
            SELECT DISTINCT media_id 
            FROM folder_media
          ) mf_exclude ON m.id = mf_exclude.media_id`;
          whereClauses.push(`mf_exclude.media_id IS NULL`);
          
          if (__DEV__) {
            logger.debug(`Media query: excludeInFolders=true, filtering out images in folders`);
          }
        }

        if (whereClauses.length > 0) {
          query += ' WHERE ' + whereClauses.join(' AND ');
        }

        // Get total count
        // CRITICAL FIX: Properly extract FROM clause and build count query
        // Remove ORDER BY/LIMIT/OFFSET from count query (they're added later)
        const fromIndex = query.indexOf(' FROM ');
        let countQueryBase = query.substring(fromIndex);
        
        // Remove ORDER BY, LIMIT, OFFSET if they exist (shouldn't at this point, but safety check)
        countQueryBase = countQueryBase.replace(/\s+ORDER\s+BY\s+[^;]*/i, '');
        countQueryBase = countQueryBase.replace(/\s+LIMIT\s+\d+/i, '');
        countQueryBase = countQueryBase.replace(/\s+OFFSET\s+\d+/i, '');
        
        const countQuery = `SELECT COUNT(DISTINCT m.id)${countQueryBase}`;
        
        // DEBUG: Log queries to diagnose empty results
        if (__DEV__) {
          logger.debug('🔍 Count query:', { 
            query: countQuery.substring(0, 300), 
            paramsCount: params.length, 
            filters,
            userId: userId || 'unauthenticated',
          });
        }
        
        const countResult = await pool.query(countQuery, params);
        const total = parseInt(countResult.rows[0].count);
        
        // DEBUG: Log count result
        if (__DEV__) {
          logger.debug('📊 Count query result:', { 
            total, 
            count: countResult.rows[0].count,
            rawCount: countResult.rows[0].count,
          });
        }

        // Add sorting and pagination
        // CRITICAL FIX: Use column mapping instead of string interpolation to prevent SQL injection
        // SAFE VERSION: Map column names to actual database columns
        const SORT_COLUMN_MAP: Record<string, string> = {
          'created_at': 'm.created_at',
          'upload_date': 'm.created_at', // Alias for upload_date
          'view_count': 'm.view_count',
          'like_count': 'm.like_count',
          'updated_at': 'm.updated_at',
        };
        
        // Use column mapping - prevents SQL injection even if validation is bypassed
        const safeColumn = SORT_COLUMN_MAP[sortBy] || 'm.created_at';
        
        // CRITICAL FIX: Validate sortOrder and use safe value
        const safeOrder = (sortOrder === 'ASC' || sortOrder === 'DESC') ? sortOrder : 'DESC';
        
        query += ` ORDER BY ${safeColumn} ${safeOrder} LIMIT $${paramCount++} OFFSET $${paramCount++}`;
        params.push(limit, offset);

        // DEBUG: Log the actual SELECT query
        if (__DEV__) {
          logger.debug('🔍 SELECT query:', { 
            query: query.substring(0, 300), 
            paramsCount: params.length,
            filters,
          });
        }

        const result = await pool.query(query, params);

        // DEBUG: Log result count
        if (__DEV__) {
          logger.debug('📊 Query result:', { 
            rowCount: result.rows.length, 
            total,
            firstRow: result.rows[0] ? { id: result.rows[0].id, title: result.rows[0].title } : null,
          });
        }

        return {
          media: result.rows.map(transformMediaRow),
          total,
        };
      } catch (error) {
        logger.error('Failed to find all media:', error);
        throw error;
      }
    },
    CACHE_TTL.MEDIA_LIST // 5 minutes cache
  );

  // CRITICAL FIX: Add user-specific data (like status) separately after cache lookup
  // This allows cache sharing across all users while still providing user-specific data
  if (userId && cachedData.media.length > 0) {
    const mediaIds = cachedData.media.map(m => m.id);
    
    // Query user's like status for all media in batch (not cached)
    const likeQuery = `
      SELECT media_id 
      FROM user_reactions 
      WHERE user_id = $1 
        AND media_id = ANY($2::uuid[]) 
        AND reaction_type = 'like'
    `;
    
    try {
      const likeResult = await pool.query(likeQuery, [userId, mediaIds]);
      const likedIds = new Set(likeResult.rows.map(r => r.media_id));
      
      // Add like status to each media item
      cachedData.media.forEach(media => {
        media.isLikedByUser = likedIds.has(media.id);
      });
    } catch (error) {
      // If like query fails, just leave isLikedByUser as false (default)
      logger.warn('Failed to fetch user like status, defaulting to false:', error);
      cachedData.media.forEach(media => {
        media.isLikedByUser = false;
      });
    }
  } else {
    // No userId - set isLikedByUser to false for all items
    cachedData.media.forEach(media => {
      media.isLikedByUser = false;
    });
  }

  return cachedData;
}

export async function updateMedia(
  id: string,
  params: UpdateMediaParams
): Promise<MediaContent | null> {
  const updates: string[] = [];
  const values: unknown[] = [];
  let paramCount = 1;

  if (params.title !== undefined) {
    updates.push(`title = $${paramCount++}`);
    values.push(params.title);
  }

  if (params.description !== undefined) {
    updates.push(`description = $${paramCount++}`);
    values.push(params.description);
  }

  if (params.processingStatus !== undefined) {
    updates.push(`processing_status = $${paramCount++}`);
    values.push(params.processingStatus);
  }

  if (params.processingError !== undefined) {
    updates.push(`processing_error = $${paramCount++}`);
    values.push(params.processingError);
  }

  if (params.thumbnailPath !== undefined) {
    updates.push(`thumbnail_path = $${paramCount++}`);
    values.push(params.thumbnailPath);
  }

  if (params.hlsPlaylistPath !== undefined) {
    updates.push(`hls_playlist_path = $${paramCount++}`);
    values.push(params.hlsPlaylistPath);
  }

  if (params.isPremium !== undefined) {
    updates.push(`is_premium = $${paramCount++}`);
    values.push(params.isPremium);
  }

  if (updates.length === 0) {
    return findMediaById(id);
  }

  updates.push(`updated_at = CURRENT_TIMESTAMP`);
  values.push(id);

  try {
    const result = await pool.query(
      `UPDATE media_content SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      values
    );

    logger.info(`✅ Media updated: ${id}`);
    if (result.rows.length === 0) return null;
    return transformMediaRow(result.rows[0]);
  } catch (error) {
    logger.error('Failed to update media:', error);
    throw error;
  }
}

export async function deleteMedia(id: string): Promise<boolean> {
  try {
    const result = await pool.query(
      'DELETE FROM media_content WHERE id = $1',
      [id]
    );
    logger.info(`✅ Media deleted: ${id}`);
    return result.rowCount ? result.rowCount > 0 : false;
  } catch (error) {
    logger.error('Failed to delete media:', error);
    throw error;
  }
}

export async function incrementViewCount(id: string): Promise<void> {
  try {
    await pool.query(
      'UPDATE media_content SET view_count = view_count + 1 WHERE id = $1',
      [id]
    );
  } catch (error) {
    logger.error('Failed to increment view count:', error);
    throw error;
  }
}

export async function assignCategories(
  mediaId: string,
  categoryIds: string[]
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Remove existing categories
    await client.query(
      'DELETE FROM media_categories WHERE media_id = $1',
      [mediaId]
    );

    // Add new categories
    if (categoryIds.length > 0) {
      const values = categoryIds
        .map((_, i) => `($1, $${i + 2})`)
        .join(', ');
      await client.query(
        `INSERT INTO media_categories (media_id, category_id) VALUES ${values}`,
        [mediaId, ...categoryIds]
      );
    }

    await client.query('COMMIT');
    logger.info(`✅ Categories assigned to media: ${mediaId}`);
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Failed to assign categories:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function assignTags(
  mediaId: string,
  tagIds: string[]
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Remove existing tags
    await client.query(
      'DELETE FROM media_tags WHERE media_id = $1',
      [mediaId]
    );

    // Add new tags
    if (tagIds.length > 0) {
      const values = tagIds
        .map((_, i) => `($1, $${i + 2})`)
        .join(', ');
      await client.query(
        `INSERT INTO media_tags (media_id, tag_id) VALUES ${values}`,
        [mediaId, ...tagIds]
      );
    }

    await client.query('COMMIT');
    logger.info(`✅ Tags assigned to media: ${mediaId}`);
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Failed to assign tags:', error);
    throw error;
  } finally {
    client.release();
  }
}

