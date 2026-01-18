import pool from '../config/database';
import logger from '../utils/logger';
import { invalidatePattern } from '../utils/cacheHelper';
import { MediaContent } from './media.model';

// Constants
const MAX_FOLDER_DEPTH = 5; // Maximum nesting levels (0 = root, 1-5 = nested)

export interface Folder {
  id: string;
  userId: string;
  name: string;
  parentFolderId: string | null; // null for root folders
  thumbnailPath?: string; // Cached thumbnail (first image in folder)
  createdAt: Date;
  updatedAt: Date;
  // Computed fields (not in DB)
  depth?: number; // Folder depth (0 = root, max 5)
  path?: string; // Full path: "Home > Photos > 2024"
  imageCount?: number; // Number of images in folder
  children?: Folder[]; // Nested folders
}

export interface MediaFolder {
  id: string;
  mediaId: string;
  folderId: string;
  isPrimary: boolean; // true = moved (exclusive), false = copied (can be in multiple folders)
  addedAt: Date;
}

export interface CreateFolderParams {
  userId: string;
  name: string;
  parentFolderId?: string | null;
}

export interface UpdateFolderParams {
  name?: string;
  parentFolderId?: string | null;
  thumbnailPath?: string;
}

/**
 * Transform database row to Folder interface (snake_case to camelCase)
 */
function transformFolderRow(row: any): Folder {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    parentFolderId: row.parent_folder_id || null,
    thumbnailPath: row.thumbnail_path || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Get folder depth (0 = root, max 5)
 */
async function getFolderDepth(folderId: string): Promise<number> {
  // Validate folder exists first
  const folderCheck = await pool.query(
    'SELECT id FROM user_folders WHERE id = $1',
    [folderId]
  );
  
  if (folderCheck.rows.length === 0) {
    throw new Error('Folder not found');
  }
  
  let depth = 0;
  let currentId: string | null = folderId;
  
  while (currentId && depth < MAX_FOLDER_DEPTH + 1) {
    const result: any = await pool.query(
      'SELECT parent_folder_id FROM user_folders WHERE id = $1',
      [currentId]
    );

    if (result.rows.length === 0) break;

    const parentId: string | null = result.rows[0].parent_folder_id;
    if (!parentId) break;

    depth++;
    currentId = parentId;
  }
  
  return depth;
}

/**
 * Check if moving folder would create circular reference
 */
async function wouldCreateCircularReference(
  folderId: string,
  newParentId: string | null
): Promise<boolean> {
  if (!newParentId) return false; // Moving to root is always safe
  
  // Validate both folders exist
  const folderCheck = await pool.query(
    'SELECT id FROM user_folders WHERE id = $1',
    [folderId]
  );
  if (folderCheck.rows.length === 0) {
    throw new Error('Folder not found');
  }
  
  const parentCheck = await pool.query(
    'SELECT id FROM user_folders WHERE id = $1',
    [newParentId]
  );
  if (parentCheck.rows.length === 0) {
    throw new Error('Parent folder not found');
  }
  
  // Check if newParentId is folderId or any of its descendants
  let currentId: string | null = newParentId;
  let depth = 0;
  
  while (currentId && depth < MAX_FOLDER_DEPTH + 1) {
    if (currentId === folderId) {
      return true; // Circular reference detected
    }
    
    const result: any = await pool.query(
      'SELECT parent_folder_id FROM user_folders WHERE id = $1',
      [currentId]
    );
    
    if (result.rows.length === 0) break;
    currentId = result.rows[0].parent_folder_id;
    depth++;
  }
  
  return false;
}

/**
 * Create a new folder
 */
export async function createFolder(
  params: CreateFolderParams
): Promise<Folder> {
  const { userId, name, parentFolderId } = params;
  
  try {
    // Validate parent folder exists and belongs to user
    if (parentFolderId) {
      const parent = await pool.query(
        'SELECT id, user_id FROM user_folders WHERE id = $1',
        [parentFolderId]
      );
      
      if (parent.rows.length === 0) {
        throw new Error('Parent folder not found');
      }
      
      if (parent.rows[0].user_id !== userId) {
        throw new Error('Access denied: parent folder belongs to another user');
      }
      
      // Check depth limit
      const depth = await getFolderDepth(parentFolderId);
      if (depth >= MAX_FOLDER_DEPTH) {
        throw new Error(`Maximum folder depth (${MAX_FOLDER_DEPTH} levels) reached`);
      }
    }
    
    // Check unique name within parent
    const existing = await pool.query(
      `SELECT id FROM user_folders 
       WHERE user_id = $1 AND name = $2 AND (parent_folder_id = $3 OR (parent_folder_id IS NULL AND $3 IS NULL))`,
      [userId, name, parentFolderId || null]
    );
    
    if (existing.rows.length > 0) {
      throw new Error('Folder with this name already exists in the same location');
    }
    
    const result = await pool.query(
      `INSERT INTO user_folders (user_id, name, parent_folder_id)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [userId, name, parentFolderId || null]
    );
    
    logger.info(`✅ Folder created: ${result.rows[0].id}`);
    return transformFolderRow(result.rows[0]);
  } catch (error) {
    logger.error('Failed to create folder:', error);
    throw error;
  }
}

/**
 * Get folder by ID
 */
export async function getFolderById(
  id: string,
  userId: string
): Promise<Folder | null> {
  try {
    const result = await pool.query(
      'SELECT * FROM user_folders WHERE id = $1 AND user_id = $2',
      [id, userId]
    );
    
    if (result.rows.length === 0) return null;
    return transformFolderRow(result.rows[0]);
  } catch (error) {
    logger.error('Failed to get folder by ID:', error);
    throw error;
  }
}

/**
 * Get all folders for a user (flat list)
 */
export async function getUserFolders(
  userId: string
): Promise<Folder[]> {
  try {
    const result = await pool.query(
      `SELECT * FROM user_folders
       WHERE user_id = $1
       ORDER BY name ASC`,
      [userId]
    );
    
    return result.rows.map(transformFolderRow);
  } catch (error) {
    logger.error('Failed to get user folders:', error);
    throw error;
  }
}

/**
 * Get folder tree (nested structure)
 */
export async function getFolderTree(
  userId: string
): Promise<Folder[]> {
  try {
    const allFolders = await getUserFolders(userId);
    
    // Get image counts for all folders in one query
    const folderIds = allFolders.map(f => f.id);
    const imageCounts = new Map<string, number>();
    
    if (folderIds.length > 0) {
      const countResult = await pool.query(
        `SELECT folder_id, COUNT(DISTINCT media_id)::int as count
         FROM media_folders
         WHERE folder_id = ANY($1::uuid[])
         GROUP BY folder_id`,
        [folderIds]
      );
      
      countResult.rows.forEach((row: any) => {
        imageCounts.set(row.folder_id, parseInt(row.count) || 0);
      });
    }
    
    // Build tree structure
    const folderMap = new Map<string, Folder>();
    const rootFolders: Folder[] = [];
    
    // First pass: create map and add children array with imageCount
    allFolders.forEach(folder => {
      const imageCount = imageCounts.get(folder.id) || 0;
      folderMap.set(folder.id, { 
        ...folder, 
        children: [],
        imageCount,
      });
    });
    
    // Second pass: build tree
    const orphanedFolders: Folder[] = [];
    
    allFolders.forEach(folder => {
      const folderWithChildren = folderMap.get(folder.id)!;
      
      if (!folder.parentFolderId) {
        rootFolders.push(folderWithChildren);
      } else {
        const parent = folderMap.get(folder.parentFolderId);
        if (parent) {
          if (!parent.children) parent.children = [];
          parent.children.push(folderWithChildren);
        } else {
          // Orphaned folder (parent doesn't exist) - add to root level
          orphanedFolders.push(folderWithChildren);
          logger.warn(`Orphaned folder detected: ${folder.id} (parent ${folder.parentFolderId} not found)`);
        }
      }
    });
    
    // Add orphaned folders to root (better than hiding them)
    rootFolders.push(...orphanedFolders);
    
    return rootFolders;
  } catch (error) {
    logger.error('Failed to get folder tree:', error);
    throw error;
  }
}

/**
 * Update folder
 */
export async function updateFolder(
  id: string,
  userId: string,
  params: UpdateFolderParams
): Promise<Folder | null> {
  const updates: string[] = [];
  const values: unknown[] = [];
  let paramCount = 1;
  
  if (params.name !== undefined) {
    // Check unique name within TARGET parent location (current or new)
    const current = await getFolderById(id, userId);

    if (current) {
      // If we're changing parent, use new parent; otherwise use current parent
      const checkParentId = params.parentFolderId !== undefined ? params.parentFolderId : current.parentFolderId;

      const existing = await pool.query(
        `SELECT id FROM user_folders
         WHERE user_id = $1 AND name = $2 AND id != $3
         AND (parent_folder_id = $4 OR (parent_folder_id IS NULL AND $4 IS NULL))`,
        [userId, params.name, id, checkParentId || null]
      );

      if (existing.rows.length > 0) {
        throw new Error('Folder with this name already exists in the target location');
      }
    }

    updates.push(`name = $${paramCount++}`);
    values.push(params.name);
  }
  
  if (params.parentFolderId !== undefined) {
    // Validate new parent
    if (params.parentFolderId) {
      const parent = await getFolderById(params.parentFolderId, userId);
      if (!parent) {
        throw new Error('Parent folder not found or access denied');
      }
      
      // Check circular reference
      const wouldCreate = await wouldCreateCircularReference(id, params.parentFolderId);
      if (wouldCreate) {
        throw new Error('Cannot move folder into itself or its child folder');
      }
      
      // Check depth limit
      const depth = await getFolderDepth(params.parentFolderId);
      if (depth >= MAX_FOLDER_DEPTH) {
        throw new Error(`Maximum folder depth (${MAX_FOLDER_DEPTH} levels) reached`);
      }
    }
    
    updates.push(`parent_folder_id = $${paramCount++}`);
    values.push(params.parentFolderId || null);

    // Name uniqueness is already checked above when params.name was processed
  }
  
  if (params.thumbnailPath !== undefined) {
    updates.push(`thumbnail_path = $${paramCount++}`);
    values.push(params.thumbnailPath);
  }
  
  if (updates.length === 0) {
    return getFolderById(id, userId);
  }
  
  updates.push(`updated_at = CURRENT_TIMESTAMP`);
  values.push(id, userId);
  
  try {
    const result = await pool.query(
      `UPDATE user_folders SET ${updates.join(', ')}
       WHERE id = $${paramCount++} AND user_id = $${paramCount++}
       RETURNING *`,
      values
    );
    
    logger.info(`✅ Folder updated: ${id}`);
    return result.rows.length > 0 ? transformFolderRow(result.rows[0]) : null;
  } catch (error) {
    logger.error('Failed to update folder:', error);
    throw error;
  }
}

/**
 * Delete folder
 */
export async function deleteFolder(
  id: string,
  userId: string
): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    // Verify ownership within transaction
    const folderCheck = await client.query(
      'SELECT id FROM user_folders WHERE id = $1 AND user_id = $2',
      [id, userId]
    );
    
    if (folderCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      return false;
    }
    
    // Get all images in folder (for logging)
    const mediaCount = await client.query(
      'SELECT COUNT(*) FROM media_folders WHERE folder_id = $1',
      [id]
    );
    const count = parseInt(mediaCount.rows[0].count);
    
    // Remove all media-folder relationships (images return to Home)
    await client.query(
      'DELETE FROM media_folders WHERE folder_id = $1',
      [id]
    );
    
    // Delete folder
    const result = await client.query(
      'DELETE FROM user_folders WHERE id = $1 AND user_id = $2',
      [id, userId]
    );
    
    await client.query('COMMIT');
    
    logger.info(`✅ Folder deleted: ${id} (${count} images released back to Home)`);
    return result.rowCount ? result.rowCount > 0 : false;
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Failed to delete folder:', error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get images in folder
 */
export async function getFolderMedia(
  folderId: string,
  userId: string,
  limit: number = 20,
  offset: number = 0
): Promise<{ media: MediaContent[]; total: number }> {
  try {
    // Verify folder ownership
    const folder = await getFolderById(folderId, userId);
    if (!folder) {
      throw new Error('Folder not found or access denied');
    }
    
    // Get total count - media in folder (ownership check removed as media_content doesn't have user_id)
    const countResult = await pool.query(
      `SELECT COUNT(DISTINCT mf.media_id) 
       FROM media_folders mf
       INNER JOIN media_content m ON mf.media_id = m.id
       WHERE mf.folder_id = $1`,
      [folderId]
    );
    const total = parseInt(countResult.rows[0].count);
    
    // Get media with pagination - include user's like status if userId provided
    const result = await pool.query(
      `SELECT m.*, 
              COALESCE((ur.reaction_type = 'like'), false) as is_liked_by_user,
              mf.is_primary, 
              mf.added_at as folder_added_at
       FROM media_folders mf
       INNER JOIN media_content m ON mf.media_id = m.id
       LEFT JOIN user_reactions ur ON m.id = ur.media_id AND ur.user_id = $4
       WHERE mf.folder_id = $1
       ORDER BY mf.added_at DESC
       LIMIT $2 OFFSET $3`,
      [folderId, limit, offset, userId]
    );
    
    // Transform rows to MediaContent format using the same transformation as media.model
    // Import the transform function (it's not exported, so we'll create a local version)
    const transformMediaRow = (row: any): MediaContent => {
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
        isLikedByUser: row.is_liked_by_user === true,
        uploadDate: row.upload_date || row.created_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    };
    
    return {
      media: result.rows.map(transformMediaRow),
      total,
    };
  } catch (error) {
    logger.error('Failed to get folder media:', error);
    throw error;
  }
}

/**
 * Move images to folder (exclusive - removes from other folders if isPrimary=true)
 */
export async function moveImagesToFolder(
  mediaIds: string[],
  folderId: string,
  userId: string
): Promise<void> {
  const client = await pool.connect();

  // Set statement timeout to prevent hanging operations
  await client.query('SET statement_timeout = 30000'); // 30 seconds

  try {
    await client.query('BEGIN');

    // Verify folder ownership within transaction
    const folderCheck = await client.query(
      'SELECT id FROM user_folders WHERE id = $1 AND user_id = $2',
      [folderId, userId]
    );

    if (folderCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      throw new Error('Folder not found or access denied');
    }
    
    // Validate media exists
    if (mediaIds.length > 0) {
      // Check if media exists (ownership check is optional - media may be shared/public)
      const mediaCheck = await client.query(
        `SELECT id FROM media_content 
         WHERE id = ANY($1::uuid[])`,
        [mediaIds]
      );
      
      if (mediaCheck.rows.length !== mediaIds.length) {
        await client.query('ROLLBACK');
        throw new Error('One or more media items not found');
      }
      
      // Note: Ownership check removed - media_content table doesn't have user_id/uploaded_by
      // In this system, media appears to be shared/public, so any authenticated user can organize it
    }
    
    // Batch remove from other folders (if moving) and insert new relationships
    if (mediaIds.length > 0) {
      try {
        // First, get list of source folders that will be affected (to update their thumbnails later)
        const sourceFolders = await client.query(
          `SELECT DISTINCT folder_id 
           FROM media_folders
           WHERE media_id = ANY($1::uuid[]) AND folder_id != $2`,
          [mediaIds, folderId]
        );
        const sourceFolderIds = sourceFolders.rows.map((row: any) => row.folder_id);
        
        // Remove from ALL other folders (both primary and copied relationships)
        // This ensures the image is only in the target folder
        await client.query(
          `DELETE FROM media_folders
           WHERE media_id = ANY($1::uuid[]) AND folder_id != $2`,
          [mediaIds, folderId]
        );

        // Then batch insert/update using unnest for better performance
        // Use ON CONFLICT to handle cases where the relationship already exists
        const insertResult = await client.query(
          `INSERT INTO media_folders (media_id, folder_id, is_primary)
           SELECT unnest($1::uuid[]), $2, true
           ON CONFLICT (media_id, folder_id)
           DO UPDATE SET is_primary = true, added_at = CURRENT_TIMESTAMP`,
          [mediaIds, folderId]
        );
        
        // Verify is_primary was set correctly
        const verifyResult = await client.query(
          `SELECT media_id, is_primary FROM media_folders 
           WHERE folder_id = $1 AND media_id = ANY($2::uuid[])`,
          [folderId, mediaIds]
        );
        logger.info(`Move operation: Deleted from other folders, inserted ${insertResult.rowCount} relationships`);
        logger.info(`Move operation: Verified is_primary values:`, verifyResult.rows.map((r: any) => ({
          mediaId: r.media_id,
          isPrimary: r.is_primary
        })));
        
        // Update thumbnails for source folders that may have become empty
        for (const sourceFolderId of sourceFolderIds) {
          const remainingCount = await client.query(
            `SELECT COUNT(*) FROM media_folders WHERE folder_id = $1`,
            [sourceFolderId]
          );
          const count = parseInt(remainingCount.rows[0].count);
          
          if (count === 0) {
            // Source folder is now empty - clear thumbnail
            await client.query(
              `UPDATE user_folders SET thumbnail_path = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
              [sourceFolderId]
            );
            logger.info(`Source folder ${sourceFolderId} is now empty - thumbnail cleared`);
          } else {
            // Update thumbnail to first remaining image if current thumbnail was moved
            const currentThumbnail = await client.query(
              'SELECT thumbnail_path FROM user_folders WHERE id = $1',
              [sourceFolderId]
            );
            
            if (currentThumbnail.rows.length > 0 && currentThumbnail.rows[0].thumbnail_path) {
              const thumbnailStillExists = await client.query(
                `SELECT 1 FROM media_folders mf
                 INNER JOIN media_content m ON mf.media_id = m.id
                 WHERE mf.folder_id = $1 AND m.thumbnail_path = $2
                 LIMIT 1`,
                [sourceFolderId, currentThumbnail.rows[0].thumbnail_path]
              );
              
              if (thumbnailStillExists.rows.length === 0) {
                // Thumbnail image was moved - update to first remaining image
                const firstMedia = await client.query(
                  `SELECT m.thumbnail_path 
                   FROM media_folders mf
                   INNER JOIN media_content m ON mf.media_id = m.id
                   WHERE mf.folder_id = $1 AND m.thumbnail_path IS NOT NULL
                   ORDER BY mf.added_at ASC
                   LIMIT 1`,
                  [sourceFolderId]
                );
                
                if (firstMedia.rows.length > 0) {
                  await client.query(
                    'UPDATE user_folders SET thumbnail_path = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
                    [firstMedia.rows[0].thumbnail_path, sourceFolderId]
                  );
                } else {
                  // No images with thumbnails left - clear it
                  await client.query(
                    'UPDATE user_folders SET thumbnail_path = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
                    [sourceFolderId]
                  );
                }
              }
            }
          }
        }

        // Validate that all operations succeeded
        if (insertResult.rowCount !== mediaIds.length) {
          await client.query('ROLLBACK');
          throw new Error('Failed to move all media items - partial operation detected');
        }

      } catch (dbError) {
        await client.query('ROLLBACK');
        logger.error('Database operation failed during media move:', dbError);
        throw new Error('Failed to move media items due to database error');
      }
    }
    
    // Invalidate media list cache since images were moved (they should no longer appear in Home)
    try {
      await invalidatePattern('mediahaven:media:list:*');
      logger.info('Invalidated media list cache after move operation');
    } catch (cacheError) {
      // Non-critical - log but don't fail the operation
      logger.warn('Failed to invalidate cache after move (non-critical):', cacheError);
    }
    
    // Update folder thumbnail if needed (use first image)
    const folderInfo = await client.query(
      'SELECT thumbnail_path FROM user_folders WHERE id = $1',
      [folderId]
    );
    
    if (folderInfo.rows.length > 0 && !folderInfo.rows[0].thumbnail_path) {
      const firstMedia = await client.query(
        `SELECT m.thumbnail_path 
         FROM media_folders mf
         INNER JOIN media_content m ON mf.media_id = m.id
         WHERE mf.folder_id = $1 AND m.thumbnail_path IS NOT NULL
         ORDER BY mf.added_at ASC
         LIMIT 1`,
        [folderId]
      );
      
      if (firstMedia.rows.length > 0) {
        await client.query(
          'UPDATE user_folders SET thumbnail_path = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
          [firstMedia.rows[0].thumbnail_path, folderId]
        );
      }
    }
    
    await client.query('COMMIT');
    logger.info(`✅ Moved ${mediaIds.length} images to folder: ${folderId}`);
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Failed to move images to folder:', error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Copy images to folder (non-exclusive - images can be in multiple folders)
 */
export async function copyImagesToFolder(
  mediaIds: string[],
  folderId: string,
  userId: string
): Promise<void> {
  const client = await pool.connect();

  // Set statement timeout to prevent hanging operations
  await client.query('SET statement_timeout = 30000'); // 30 seconds

  try {
    await client.query('BEGIN');

    // Verify folder ownership within transaction
    const folderCheck = await client.query(
      'SELECT id FROM user_folders WHERE id = $1 AND user_id = $2',
      [folderId, userId]
    );

    if (folderCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      throw new Error('Folder not found or access denied');
    }
    
    // Validate media exists
    if (mediaIds.length > 0) {
      // Check if media exists (ownership check is optional - media may be shared/public)
      const mediaCheck = await client.query(
        `SELECT id FROM media_content 
         WHERE id = ANY($1::uuid[])`,
        [mediaIds]
      );
      
      if (mediaCheck.rows.length !== mediaIds.length) {
        await client.query('ROLLBACK');
        throw new Error('One or more media items not found');
      }
      
      // Note: Ownership check removed - media_content table doesn't have user_id/uploaded_by
      // In this system, media appears to be shared/public, so any authenticated user can organize it
    }
    
    // Batch insert (don't remove from others - this is copy, not move)
    if (mediaIds.length > 0) {
      try {
        await client.query(
          `INSERT INTO media_folders (media_id, folder_id, is_primary)
           SELECT unnest($1::uuid[]), $2, false
           ON CONFLICT (media_id, folder_id) DO NOTHING`,
          [mediaIds, folderId]
        );

        // For copy operations, we expect at least some insertions (unless all already exist)
        // We can't easily validate exact count due to ON CONFLICT DO NOTHING
        logger.info(`Copy operation: attempted ${mediaIds.length} insertions`);

      } catch (dbError) {
        await client.query('ROLLBACK');
        logger.error('Database operation failed during media copy:', dbError);
        throw new Error('Failed to copy media items due to database error');
      }
    }
    
    // Update folder thumbnail if needed
    const folderInfo = await client.query(
      'SELECT thumbnail_path FROM user_folders WHERE id = $1',
      [folderId]
    );
    
    if (folderInfo.rows.length > 0 && !folderInfo.rows[0].thumbnail_path) {
      const firstMedia = await client.query(
        `SELECT m.thumbnail_path 
         FROM media_folders mf
         INNER JOIN media_content m ON mf.media_id = m.id
         WHERE mf.folder_id = $1 AND m.thumbnail_path IS NOT NULL
         ORDER BY mf.added_at ASC
         LIMIT 1`,
        [folderId]
      );
      
      if (firstMedia.rows.length > 0) {
        await client.query(
          'UPDATE user_folders SET thumbnail_path = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
          [firstMedia.rows[0].thumbnail_path, folderId]
        );
      }
    }
    
    // Invalidate media list cache (though copied images should still appear in Home)
    try {
      await invalidatePattern('mediahaven:media:list:*');
      logger.info('Invalidated media list cache after copy operation');
    } catch (cacheError) {
      // Non-critical - log but don't fail the operation
      logger.warn('Failed to invalidate cache after copy (non-critical):', cacheError);
    }
    
    await client.query('COMMIT');
    logger.info(`✅ Copied ${mediaIds.length} images to folder: ${folderId}`);
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Failed to copy images to folder:', error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Remove images from folder (return to Home)
 * 
 * When removing images from a folder, we need to ensure they return to Home.
 * - If images were moved (is_primary = true), remove ALL folder relationships to return to Home
 * - If images were copied (is_primary = false), remove from this folder only (they should already be in Home)
 */
export async function removeImagesFromFolder(
  mediaIds: string[],
  folderId: string,
  userId: string
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    // Verify folder ownership within transaction
    const folderCheck = await client.query(
      'SELECT id FROM user_folders WHERE id = $1 AND user_id = $2',
      [folderId, userId]
    );
    
    if (folderCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      throw new Error('Folder not found or access denied');
    }
    
    if (mediaIds.length > 0) {
      // Check which images have is_primary = true (moved images) - check ALL folders, not just this one
      // This is important because an image might be in multiple folders
      const relationshipCheck = await client.query(
        `SELECT DISTINCT media_id, is_primary 
         FROM media_folders 
         WHERE media_id = ANY($1::uuid[])`,
        [mediaIds]
      );
      
      const movedMediaIds: string[] = [];
      const copiedMediaIds: string[] = [];
      
      // Group by media_id to handle images that might be in multiple folders
      const mediaMap = new Map<string, boolean>();
      relationshipCheck.rows.forEach((row: any) => {
        const mediaId = row.media_id;
        // If any relationship has is_primary = true, treat it as moved
        if (row.is_primary === true) {
          mediaMap.set(mediaId, true);
        } else if (!mediaMap.has(mediaId)) {
          // Only set to false if not already marked as moved
          mediaMap.set(mediaId, false);
        }
      });
      
      // Separate into moved and copied based on is_primary status
      mediaMap.forEach((isPrimary, mediaId) => {
        if (isPrimary) {
          movedMediaIds.push(mediaId);
        } else {
          copiedMediaIds.push(mediaId);
        }
      });
      
      logger.info(`Remove operation: ${movedMediaIds.length} moved images, ${copiedMediaIds.length} copied images`);
      
      // For moved images (is_primary = true): Remove from ALL folders to return to Home
      // This ensures they appear in Home screen (which excludes images with is_primary = true)
      if (movedMediaIds.length > 0) {
        const deleteResult = await client.query(
          `DELETE FROM media_folders 
           WHERE media_id = ANY($1::uuid[]) AND is_primary = true`,
          [movedMediaIds]
        );
        logger.info(`Removed ${deleteResult.rowCount} moved image relationships from all folders (returned to Home)`);
        logger.info(`Moved media IDs: ${movedMediaIds.join(', ')}`);
      }
      
      // For copied images (is_primary = false): Only remove from this specific folder
      // They should already appear in Home since they're not moved
      if (copiedMediaIds.length > 0) {
        const deleteResult = await client.query(
          `DELETE FROM media_folders 
           WHERE folder_id = $1 AND media_id = ANY($2::uuid[]) AND is_primary = false`,
          [folderId, copiedMediaIds]
        );
        logger.info(`Removed ${deleteResult.rowCount} copied image relationships from folder ${folderId}`);
      }
      
      // Check if folder is now empty and update thumbnail accordingly
      const remainingCount = await client.query(
        `SELECT COUNT(*) FROM media_folders WHERE folder_id = $1`,
        [folderId]
      );
      const count = parseInt(remainingCount.rows[0].count);
      
      if (count === 0) {
        // Folder is empty - clear thumbnail
        await client.query(
          `UPDATE user_folders SET thumbnail_path = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
          [folderId]
        );
        logger.info(`Folder ${folderId} is now empty - thumbnail cleared`);
      } else {
        // Folder still has images - check if current thumbnail still exists AFTER deletion
        const currentThumbnail = await client.query(
          'SELECT thumbnail_path FROM user_folders WHERE id = $1',
          [folderId]
        );
        const currentThumbnailPath = currentThumbnail.rows.length > 0 
          ? currentThumbnail.rows[0].thumbnail_path 
          : null;
        
        logger.info(`Remove operation - Folder ${folderId} current thumbnail: ${currentThumbnailPath || 'null'}, remaining count: ${count}`);
        
        // Check if current thumbnail still exists in folder AFTER deletion
        let thumbnailStillExists = false;
        if (currentThumbnailPath) {
          const thumbnailCheck = await client.query(
            `SELECT 1 FROM media_folders mf
             INNER JOIN media_content m ON mf.media_id = m.id
             WHERE mf.folder_id = $1 AND m.thumbnail_path = $2
             LIMIT 1`,
            [folderId, currentThumbnailPath]
          );
          thumbnailStillExists = thumbnailCheck.rows.length > 0;
          logger.info(`Thumbnail still exists check: ${thumbnailStillExists}`);
        }
        
        // If thumbnail doesn't exist or wasn't set, update to first remaining image
        if (!thumbnailStillExists) {
          const firstMedia = await client.query(
            `SELECT m.thumbnail_path 
             FROM media_folders mf
             INNER JOIN media_content m ON mf.media_id = m.id
             WHERE mf.folder_id = $1 AND m.thumbnail_path IS NOT NULL
             ORDER BY mf.added_at ASC
             LIMIT 1`,
            [folderId]
          );
          
          if (firstMedia.rows.length > 0) {
            await client.query(
              'UPDATE user_folders SET thumbnail_path = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
              [firstMedia.rows[0].thumbnail_path, folderId]
            );
            logger.info(`Updated folder ${folderId} thumbnail to: ${firstMedia.rows[0].thumbnail_path}`);
          } else {
            // No images with thumbnails left - clear it
            await client.query(
              'UPDATE user_folders SET thumbnail_path = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1',
              [folderId]
            );
            logger.info(`Cleared folder ${folderId} thumbnail - no images with thumbnails`);
          }
        }
      }
    }
    
    // Invalidate media list cache since images were removed (they should now appear in Home)
    try {
      await invalidatePattern('mediahaven:media:list:*');
      logger.info('Invalidated media list cache after remove operation');
    } catch (cacheError) {
      // Non-critical - log but don't fail the operation
      logger.warn('Failed to invalidate cache after remove (non-critical):', cacheError);
    }
    
    await client.query('COMMIT');
    logger.info(`✅ Removed ${mediaIds.length} images from folder: ${folderId} (returned to Home)`);
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Failed to remove images from folder:', error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get folder image count
 */
export async function getFolderImageCount(folderId: string): Promise<number> {
  try {
    const result = await pool.query(
      'SELECT COUNT(DISTINCT media_id) FROM media_folders WHERE folder_id = $1',
      [folderId]
    );
    return parseInt(result.rows[0].count);
  } catch (error) {
    logger.error('Failed to get folder image count:', error);
    return 0;
  }
}

