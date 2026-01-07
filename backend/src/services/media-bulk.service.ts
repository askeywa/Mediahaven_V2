import pool from '../config/database';
import logger from '../utils/logger';
import { generateFileChecksum, checkDuplicate } from '../middleware/fileValidation.middleware';
import imageService from './image.service';
import videoService from './video.service';
import { cacheService } from './cache.service';
import path from 'path';
import fs from 'fs/promises';

// Import ExifReader for EXIF data extraction
import ExifReader from 'exifreader';

export interface BulkUploadResult {
  media: any | null;
  skipped: boolean;
  reason?: string;
  error?: string;
}

export interface BulkUploadProgress {
  totalFiles: number;
  completedFiles: number;
  failedFiles: number;
  skippedFiles: number;
  uploadedBytes: number;
  totalBytes: number;
}

export class MediaBulkService {
  // Cache for column existence checks to avoid repeated queries
  private columnCache: Map<string, boolean> = new Map();

  /**
   * Check if a column exists in a table (cached)
   */
  private async checkColumnExists(tableName: string, columnName: string): Promise<boolean> {
    const key = `${tableName}.${columnName}`;
    if (this.columnCache.has(key)) {
      return this.columnCache.get(key)!;
    }

    const result = await pool.query(
      `
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = $1 AND column_name = $2
    `,
      [tableName, columnName]
    );

    const exists = result.rows.length > 0;
    this.columnCache.set(key, exists);
    return exists;
  }
  /**
   * Process uploaded file with duplicate detection
   */
  async processUpload(
    file: Express.Multer.File,
    folderId: string,
    adminId: string,
    duplicateAction: 'skip' | 'replace' | 'keep_both' = 'skip'
  ): Promise<BulkUploadResult> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Generate checksum
      const checksum = await generateFileChecksum(file.path);

      // Check for duplicate
      const duplicateCheck = await checkDuplicate(checksum, pool);

      if (duplicateCheck.isDuplicate) {
        if (duplicateAction === 'skip') {
          // Clean up temp file - don't rollback, just return early
          // The transaction will be rolled back in the finally block
          await fs.unlink(file.path).catch(() => {});
          await client.query('ROLLBACK');
          const existingTitle = duplicateCheck.existingMedia?.title || duplicateCheck.existingMedia?.full_res_path || 'existing file';
          return {
            media: null,
            skipped: true,
            reason: `Duplicate file detected. A file with the same content already exists: "${existingTitle}". Skipped to avoid duplicates.`,
          };
        } else if (duplicateAction === 'replace') {
          // Delete existing media before processing new one
          await this.deleteMedia(duplicateCheck.existingMedia!.id, adminId, client);
          // Continue processing the new file (will replace the old one)
        }
        // For 'keep_both', we continue processing - the UUID-based filename ensures uniqueness
        // The duplicate is detected but allowed with a unique filename
      }

      // Extract EXIF data if image
      const isImage = file.mimetype.startsWith('image/');
      let exifData: any = null;
      let exifDateTaken: Date | null = null;

      if (isImage) {
        try {
          const fileBuffer = await fs.readFile(file.path);
          const tags = ExifReader.load(fileBuffer.buffer);
          exifData = {
            dateTimeOriginal: tags.DateTimeOriginal?.description,
            camera: tags.Model?.description,
            location: tags.GPSLatitude
              ? {
                  latitude: tags.GPSLatitude.description,
                  longitude: tags.GPSLongitude?.description,
                }
              : null,
            iso: tags.ISOSpeedRatings?.description,
            fNumber: tags.FNumber?.description,
            exposureTime: tags.ExposureTime?.description,
          };

          // Parse date if available
          if (tags.DateTimeOriginal?.description) {
            try {
              exifDateTaken = new Date(tags.DateTimeOriginal.description);
            } catch (e) {
              // Invalid date, ignore
            }
          }
        } catch (error) {
          logger.warn('EXIF extraction failed:', error);
        }
      }

      // Process based on type
      let processedPaths: any = {};
      let mediaData: any = {};

      if (isImage) {
        // Process image
        const fileBuffer = await fs.readFile(file.path);
        logger.info(`Processing image: ${file.originalname} (${file.size} bytes, ${file.mimetype})`);
        const processed = await imageService.processImage(fileBuffer, file.originalname);
        logger.info(`Image processed successfully: ${file.originalname}`);

        processedPaths = {
          fullRes: processed.fullResPath,
          thumbnail: processed.thumbnailPath,
          lowQuality: processed.lowQualityPath, // 40% JPEG quality, same dimensions as original
        };

        mediaData = {
          width: processed.width,
          height: processed.height,
        };
      } else {
        // Process video
        const metadata = await videoService.getVideoMetadata(file.path);
        
        // Move file to permanent location
        const videoDir = path.join('uploads', 'videos', 'original');
        await fs.mkdir(videoDir, { recursive: true });
        const finalPath = path.join(videoDir, `${Date.now()}-${path.basename(file.path)}`);
        await fs.rename(file.path, finalPath);

        processedPaths = {
          fullRes: finalPath,
          hlsPlaylist: null, // Will be set after transcoding
        };

        mediaData = {
          width: metadata.width,
          height: metadata.height,
          duration: metadata.duration,
        };

        // Start video processing (async)
        // Note: Video transcoding will be handled separately
        // For now, we'll mark it as processing and update later
        // In production, this should be handled by a job queue
      }

      // Generate title from filename
      const title = this.generateTitle(file.originalname);

      // Check which optional columns exist (using cached method)
      const hasChecksumColumn = await this.checkColumnExists('media_content', 'file_checksum');
      const hasExifColumn = await this.checkColumnExists('media_content', 'exif_data');
      const hasUploadedByColumn = await this.checkColumnExists('media_content', 'uploaded_by');

      // Build INSERT statement dynamically based on available columns
      const columns: string[] = [
        'type', 'title', 'description', 'original_filename', 'full_res_path',
        'file_size', 'mime_type'
      ];
      const values: any[] = [
        isImage ? 'image' : 'video',
        title,
        null, // description
        file.originalname,
        processedPaths.fullRes,
        file.size,
        file.mimetype,
      ];
      let paramIndex = values.length + 1;

      if (hasChecksumColumn) {
        columns.push('file_checksum', 'checksum_algorithm');
        values.push(checksum, 'sha256');
        paramIndex += 2;
      }

      if (hasExifColumn) {
        columns.push('exif_data', 'exif_date_taken');
        values.push(exifData ? JSON.stringify(exifData) : null, exifDateTaken);
        paramIndex += 2;
      }

      columns.push('thumbnail_path', 'low_quality_path', 'hls_playlist_path', 'width', 'height', 'duration');
      values.push(
        processedPaths.thumbnail || null,
        processedPaths.lowQuality || null, // 40% JPEG quality, same dimensions as original
        processedPaths.hlsPlaylist || null,
        mediaData.width || null,
        mediaData.height || null,
        mediaData.duration || null
      );
      paramIndex += 6; // thumbnail_path, low_quality_path, hls_playlist_path, width, height, duration

      if (hasUploadedByColumn) {
        columns.push('uploaded_by');
        values.push(adminId);
        paramIndex += 1;
      }

      columns.push('processing_status');
      values.push(isImage ? 'completed' : 'processing');

      // Generate placeholders
      const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');

      // Save to database
      const result = await client.query(
        `
        INSERT INTO media_content (${columns.join(', ')})
        VALUES (${placeholders})
        RETURNING *
      `,
        values
      );

      const media = result.rows[0];

      // Link to folder with display_order
      await client.query(
        `
        INSERT INTO folder_media (folder_id, media_id, added_by, display_order)
        VALUES ($1, $2, $3, 
          COALESCE((SELECT MAX(display_order) + 1 FROM folder_media WHERE folder_id = $1), 0)
        )
        ON CONFLICT (folder_id, media_id) DO NOTHING
      `,
        [folderId, media.id, adminId]
      );

      await client.query('COMMIT');

      // Clean up temp file
      if (isImage) {
        await fs.unlink(file.path).catch(() => {});
      }

      // Invalidate cache
      await cacheService.invalidateFolderMediaRelationships(folderId);
      await cacheService.invalidateMediaMetadata(media.id);

      return { media, skipped: false };
      } catch (error: any) {
        await client.query('ROLLBACK').catch(() => {}); // Ignore rollback errors
        logger.error('Error processing upload:', error);
        logger.error('Error details:', {
          filename: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          error: error.message,
          stack: error.stack,
        });
        
        // Clean up temp file on error
        await fs.unlink(file.path).catch(() => {});

        return {
          media: null,
          skipped: false,
          error: error.message || 'Unknown error during image processing',
        };
      } finally {
        client.release();
      }
  }

  /**
   * Bulk upload files
   */
  async bulkUpload(
    files: Express.Multer.File[],
    folderId: string,
    adminId: string,
    duplicateAction: 'skip' | 'replace' | 'keep_both' = 'skip'
  ): Promise<{
    success: boolean;
    uploaded: any[];
    skipped: any[];
    failed: any[];
    sessionId: string;
  }> {
    // Create session without transaction (it's independent)
    const sessionClient = await pool.connect();
    let sessionId: string | null = null;

    try {
      // Create upload session (no transaction needed for simple insert)
      const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
      const sessionResult = await sessionClient.query(
        `
        INSERT INTO upload_sessions (
          admin_id, folder_id, total_files, total_bytes, duplicate_action, status
        ) VALUES ($1, $2, $3, $4, $5, 'in_progress')
        RETURNING id
      `,
        [adminId, folderId, files.length, totalBytes, duplicateAction]
      );

      sessionId = sessionResult.rows[0].id;
    } catch (error: any) {
      logger.error('Error creating upload session:', error);
      throw error;
    } finally {
      sessionClient.release(); // Release immediately after session creation
    }

    // Track stats for batch update
    const uploaded: any[] = [];
    const skipped: any[] = [];
    const failed: any[] = [];
    let uploadedBytes = 0;
    const uploadedMediaIds: string[] = [];

    // Process files sequentially to avoid overwhelming the system
    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      try {
        const result = await this.processUpload(file, folderId, adminId, duplicateAction);

        if (result.skipped) {
          skipped.push({
            filename: file.originalname,
            reason: result.reason,
          });
        } else if (result.error) {
          failed.push({
            filename: file.originalname,
            error: result.error,
          });
        } else if (result.media) {
          uploaded.push(result.media);
          uploadedBytes += file.size;
          uploadedMediaIds.push(result.media.id);
        }
      } catch (error: any) {
        logger.error(`Error processing file ${file.originalname}:`, error);
        failed.push({
          filename: file.originalname,
          error: error.message,
        });
      }
    }

    // Determine final status
    const finalStatus =
      uploaded.length > 0 && failed.length > 0
        ? 'partial' // Some succeeded, some failed
        : failed.length === files.length
        ? 'failed' // All failed
        : 'completed'; // All succeeded (including skipped)

    // Build error messages object
    const errorMessages: any = {};
    if (failed.length > 0) {
      failed.forEach((f) => {
        errorMessages[f.filename] = f.error;
      });
    }

    // Batch update session with all stats at once
    const updateClient = await pool.connect();
    try {
      await updateClient.query(
        `
        UPDATE upload_sessions 
        SET 
          status = $1,
          completed_files = $2,
          skipped_files = $3,
          failed_files = $4,
          uploaded_bytes = $5,
          uploaded_media_ids = $6,
          completed_at = CURRENT_TIMESTAMP,
          error_messages = $7
        WHERE id = $8
      `,
        [
          finalStatus,
          uploaded.length,
          skipped.length,
          failed.length,
          uploadedBytes,
          uploadedMediaIds.length > 0 ? uploadedMediaIds : null,
          Object.keys(errorMessages).length > 0 ? JSON.stringify(errorMessages) : null,
          sessionId,
        ]
      );
    } finally {
      updateClient.release();
    }

    // Invalidate cache
    await cacheService.invalidateFolderMediaRelationships(folderId);
    await cacheService.invalidateFolderTree();

    return {
      success: finalStatus === 'completed' || finalStatus === 'partial',
      uploaded,
      skipped,
      failed,
      sessionId: sessionId || '',
    };
  }

  /**
   * Get upload session status
   */
  async getUploadSession(sessionId: string): Promise<any | null> {
    const result = await pool.query('SELECT * FROM upload_sessions WHERE id = $1', [sessionId]);

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  }

  /**
   * Generate title from filename with edge case handling
   */
  private generateTitle(filename: string): string {
    if (!filename || filename.trim() === '') {
      return 'Untitled';
    }

    // Remove extension (handle multiple dots)
    const nameWithoutExt = filename.replace(/\.[^.]*$/, '') || filename;
    if (!nameWithoutExt || nameWithoutExt.trim() === '') {
      return 'Untitled';
    }

    return nameWithoutExt
      .replace(/[-_]/g, ' ') // Replace dashes/underscores with spaces
      .replace(/\b\w/g, (l) => l.toUpperCase()) // Capitalize words
      .trim() || 'Untitled';
  }

  /**
   * Get sorted media for folder
   */
  async getMediaSorted(
    folderId: string,
    sortField: string = 'created_at',
    sortDirection: 'ASC' | 'DESC' = 'DESC'
  ): Promise<any[]> {
    // Whitelist map for ORDER BY to prevent SQL injection
    const hasExifDateColumn = await this.checkColumnExists('media_content', 'exif_date_taken');
    
    const fieldMap: Record<string, string> = {
      'name': 'm.title',
      'created_at': 'm.created_at',
      'updated_at': 'm.updated_at',
      'file_size': 'm.file_size',
      'exif_date_taken': hasExifDateColumn ? 'm.exif_date_taken' : 'm.created_at',
    };

    // Use whitelist map - safer than string concatenation
    const orderByField = fieldMap[sortField] || 'm.created_at';

    // Check if is_deleted column exists in media_content
    const hasIsDeletedColumn = await this.checkColumnExists('media_content', 'is_deleted');

    // Build WHERE clause based on column existence
    const whereClause = hasIsDeletedColumn
      ? 'WHERE fm.folder_id = $1 AND (m.is_deleted = false OR m.is_deleted IS NULL)'
      : 'WHERE fm.folder_id = $1';

    const result = await pool.query(
      `
      SELECT 
        m.id,
        m.type,
        m.title,
        m.description,
        m.original_filename,
        m.full_res_path,
        m.thumbnail_path,
        m.hls_playlist_path,
        m.file_size,
        m.mime_type,
        m.width,
        m.height,
        m.duration,
        m.processing_status,
        m.view_count,
        m.like_count,
        m.is_premium,
        m.created_at,
        m.updated_at,
        fm.display_order
      FROM media_content m
      INNER JOIN folder_media fm ON m.id = fm.media_id
      ${whereClause}
      ORDER BY ${orderByField} ${sortDirection === 'ASC' ? 'ASC' : 'DESC'},
               fm.display_order ASC,
               m.created_at DESC
    `,
      [folderId]
    );

    // Transform snake_case to camelCase for frontend
    return result.rows.map((row: any) => ({
      id: row.id,
      type: row.type,
      title: row.title,
      description: row.description,
      originalFilename: row.original_filename,
      fullResPath: row.full_res_path,
      thumbnailPath: row.thumbnail_path,
      hlsPlaylistPath: row.hls_playlist_path,
      fileSize: row.file_size,
      mimeType: row.mime_type,
      width: row.width,
      height: row.height,
      duration: row.duration,
      processingStatus: row.processing_status || 'completed',
      viewCount: row.view_count || 0,
      likeCount: row.like_count || 0,
      isPremium: row.is_premium || false,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      displayOrder: row.display_order,
    }));
  }

  /**
   * Bulk rename with pattern
   */
  async bulkRename(
    mediaIds: string[],
    pattern: 'prefix' | 'suffix' | 'replace' | 'sequential',
    config: {
      prefix?: string;
      suffix?: string;
      find?: string;
      replace?: string;
      startNumber?: number;
      padLength?: number;
    },
    adminId: string
  ): Promise<void> {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      // Get all media items
      const mediaResult = await client.query(
        `
        SELECT id, title, original_filename
        FROM media_content
        WHERE id = ANY($1) AND is_deleted = false
        ORDER BY created_at ASC
      `,
        [mediaIds]
      );

      const mediaItems = mediaResult.rows;

      if (mediaItems.length === 0) {
        throw new Error('No media items found');
      }

      // Generate new titles based on pattern
      const updates: Array<{ id: string; newTitle: string }> = [];

      for (let i = 0; i < mediaItems.length; i++) {
        const item = mediaItems[i];
        let newTitle = item.title;

        switch (pattern) {
          case 'prefix':
            if (config.prefix) {
              newTitle = `${config.prefix}${item.title}`;
            }
            break;

          case 'suffix':
            if (config.suffix) {
              newTitle = `${item.title}${config.suffix}`;
            }
            break;

          case 'replace':
            if (config.find && config.replace !== undefined) {
              const regex = new RegExp(config.find, 'g');
              newTitle = item.title.replace(regex, config.replace);
            }
            break;

          case 'sequential':
            if (config.prefix !== undefined) {
              const number = (config.startNumber || 1) + i;
              const paddedNumber = String(number).padStart(config.padLength || 3, '0');
              newTitle = `${config.prefix}${paddedNumber}`;
            }
            break;
        }

        // Ensure title is not empty
        if (!newTitle || newTitle.trim() === '') {
          newTitle = item.original_filename || `Media ${i + 1}`;
        }

        updates.push({ id: item.id, newTitle: newTitle.trim() });
      }

      // Update all media items
      for (const update of updates) {
        await client.query(
          `
          UPDATE media_content
          SET title = $1, updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `,
          [update.newTitle, update.id]
        );
      }

      // Log audit
      await client.query(
        `
        INSERT INTO audit_logs (admin_id, action, resource_type, changes, metadata)
        VALUES ($1, $2, $3, $4, $5)
      `,
        [
          adminId,
          'bulk_rename_media',
          'media',
          JSON.stringify({ pattern, count: updates.length }),
          JSON.stringify({ mediaIds, config }),
        ]
      );

      await client.query('COMMIT');

      // Invalidate cache for all renamed media
      for (const mediaId of mediaIds) {
        await cacheService.invalidateMediaMetadata(mediaId);
      }
    } catch (error: any) {
      await client.query('ROLLBACK');
      logger.error('Error in bulk rename:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Delete media (helper)
   */
  private async deleteMedia(mediaId: string, adminId: string, client: any): Promise<void> {
    await client.query(
      `
      UPDATE media_content 
      SET 
        is_deleted = true,
        deleted_at = CURRENT_TIMESTAMP,
        deleted_by = $1
      WHERE id = $2
    `,
      [adminId, mediaId]
    );
  }
}

export const mediaBulkService = new MediaBulkService();

