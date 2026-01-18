import { Request, Response } from 'express';
import { promises as fs } from 'fs';
import path from 'path';
import * as mediaModel from '../models/media.model';
import * as categoryModel from '../models/category.model';
import * as tagModel from '../models/tag.model';
import imageService from '../services/image.service';
import videoService from '../services/video.service';
import * as accessCheckService from '../services/accessCheck.service';
import logger from '../utils/logger';
import config from '../config/environment';
import pool from '../config/database';
import { __DEV__ } from '../utils/cacheHelper';

// Initialize services
export async function initializeMediaServices(): Promise<void> {
  await imageService.initialize();
  await videoService.initialize();
}

// Upload image (admin only)
export async function uploadImage(req: Request, res: Response): Promise<void> {
  try {
    if (!req.file) {
      res.status(400).json({
        success: false,
        error: 'No file uploaded',
      });
      return;
    }

    const { title, description, isPremium, categoryIds, tagIds } = req.body;

    if (!title) {
      res.status(400).json({
        success: false,
        error: 'Title is required',
      });
      return;
    }

    // Read uploaded file
    const fileBuffer = await fs.readFile(req.file.path);

    // Process image
    const processed = await imageService.processImage(
      fileBuffer,
      req.file.originalname
    );

    // Create media record
    const media = await mediaModel.createMedia({
      type: 'image',
      title,
      description,
      originalFilename: req.file.originalname,
      fullResPath: processed.fullResPath,
      thumbnailPath: processed.thumbnailPath,
      lowQualityPath: processed.lowQualityPath, // 40% JPEG quality, same dimensions as original
      fileSize: processed.fileSize,
      width: processed.width,
      height: processed.height,
      mimeType: req.file.mimetype,
      isPremium: isPremium === 'true' || isPremium === true,
    });

    // Assign categories
    if (categoryIds) {
      const catIds = Array.isArray(categoryIds) ? categoryIds : [categoryIds];
      await mediaModel.assignCategories(media.id, catIds);
    }

    // Assign tags
    if (tagIds) {
      const tIds = Array.isArray(tagIds) ? tagIds : [tagIds];
      await mediaModel.assignTags(media.id, tIds);
    }

    // Delete temp file
    await fs.unlink(req.file.path);

    res.status(201).json({
      success: true,
      message: 'Image uploaded successfully',
      data: { media },
    });
  } catch (error) {
    logger.error('Image upload failed:', error);
    
    // Clean up temp file on error
    if (req.file?.path) {
      try {
        await fs.unlink(req.file.path);
      } catch {
        // Ignore cleanup errors
      }
    }

    res.status(500).json({
      success: false,
      error: 'Failed to upload image',
    });
  }
}

// Upload video (admin only)
export async function uploadVideo(req: Request, res: Response): Promise<void> {
  try {
    if (!req.file) {
      res.status(400).json({
        success: false,
        error: 'No file uploaded',
      });
      return;
    }

    const { title, description, isPremium, categoryIds, tagIds } = req.body;

    if (!title) {
      res.status(400).json({
        success: false,
        error: 'Title is required',
      });
      return;
    }

    // Check if FFmpeg is available
    const ffmpegAvailable = await videoService.checkFFmpeg();
    if (!ffmpegAvailable) {
      res.status(503).json({
        success: false,
        error: 'Video processing is temporarily unavailable. FFmpeg is not installed.',
      });
      return;
    }

    // Get video metadata first
    const metadata = await videoService.getVideoMetadata(req.file.path);

    // Create initial media record with pending status
    const media = await mediaModel.createMedia({
      type: 'video',
      title,
      description,
      originalFilename: req.file.originalname,
      fullResPath: req.file.path, // Temp path for now
      fileSize: req.file.size,
      width: metadata.width,
      height: metadata.height,
      duration: metadata.duration,
      mimeType: req.file.mimetype,
      isPremium: isPremium === 'true' || isPremium === true,
    });

    // Assign categories
    if (categoryIds) {
      const catIds = Array.isArray(categoryIds) ? categoryIds : [categoryIds];
      await mediaModel.assignCategories(media.id, catIds);
    }

    // Assign tags
    if (tagIds) {
      const tIds = Array.isArray(tagIds) ? tagIds : [tagIds];
      await mediaModel.assignTags(media.id, tIds);
    }

    // Start video processing (async - don't wait)
    processVideoAsync(media.id, req.file.path, req.file.originalname);

    res.status(202).json({
      success: true,
      message: 'Video upload started. Processing in background.',
      data: { media },
    });
  } catch (error) {
    logger.error('Video upload failed:', error);
    
    // Clean up temp file on error
    if (req.file?.path) {
      try {
        await fs.unlink(req.file.path);
      } catch {
        // Ignore cleanup errors
      }
    }

    res.status(500).json({
      success: false,
      error: 'Failed to upload video',
    });
  }
}

// Background video processing
async function processVideoAsync(
  mediaId: string,
  tempPath: string,
  originalFilename: string
): Promise<void> {
  try {
    logger.info(`🎬 Starting video processing: ${mediaId}`);

    // Update status to processing
    await mediaModel.updateMedia(mediaId, {
      processingStatus: 'processing',
    });

    // Process video
    const processed = await videoService.processVideo(tempPath, originalFilename);

    // Update media with processed paths and full res path
    await pool.query(
      'UPDATE media_content SET full_res_path = $1, thumbnail_path = $2, hls_playlist_path = $3, processing_status = $4, updated_at = CURRENT_TIMESTAMP WHERE id = $5',
      [processed.originalPath, processed.thumbnailPath, processed.hlsPlaylistPath, 'completed', mediaId]
    );

    // Delete temp file
    await fs.unlink(tempPath);

    logger.info(`✅ Video processing completed: ${mediaId}`);
  } catch (error) {
    logger.error(`❌ Video processing failed: ${mediaId}`, error);

    // Update status to failed
    await mediaModel.updateMedia(mediaId, {
      processingStatus: 'failed',
      processingError: error instanceof Error ? error.message : 'Unknown error',
    });

    // Clean up temp file
    try {
      await fs.unlink(tempPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

// Get all media with filters (admin and user)
export async function getAllMedia(req: Request, res: Response): Promise<void> {
  try {
    const {
      type,
      isPremium,
      categoryId,
      tagId,
      search,
      page = '1',
      limit = '20',
      sortBy = 'upload_date',
      sortOrder = 'DESC',
    } = req.query;

    const pageNum = parseInt(page as string);
    const limitNum = parseInt(limit as string);
    const offset = (pageNum - 1) * limitNum;

    const filters: mediaModel.MediaFilters = {};
    if (type) filters.type = type as 'image' | 'video';
    if (isPremium !== undefined) filters.isPremium = isPremium === 'true';
    if (categoryId) filters.categoryId = categoryId as string;
    if (tagId) filters.tagId = tagId as string;
    if (search) filters.search = search as string;
    // Folder filters
    if (req.query.folderId) filters.folderId = req.query.folderId as string;
    if (req.query.excludeInFolders === 'true') filters.excludeInFolders = true;

    // CRITICAL FIX: Pass userId to include user's like status in response
    const userId = req.user?.id; // undefined if not authenticated
    
    // Check if user is admin (admin sees all media)
    // CRITICAL FIX: Only check userType === 'admin', not role property
    // Regular users might have role property, which would incorrectly grant admin access
    const isAdmin = (req as any).user?.userType === 'admin';

    // DEBUG: Log before database query
    if (__DEV__) {
      logger.debug('🔍 getAllMedia: Before query', {
        filters,
        limitNum,
        offset,
        sortBy,
        sortOrder,
        userId: userId || 'unauthenticated',
        isAdmin,
      });
    }

    const { media, total } = await mediaModel.findAllMedia(
      filters,
      limitNum,
      offset,
      sortBy as string,
      sortOrder as 'ASC' | 'DESC',
      userId // Pass userId to include like status
    );

    // DEBUG: Log after database query (before access filtering)
    if (__DEV__) {
      logger.debug('📊 getAllMedia: After query (before access filter)', {
        mediaCount: media.length,
        total,
        firstItem: media[0] ? { id: media[0].id, title: media[0].title } : null,
      });
    }

    // Filter media by access (if user is authenticated and not admin)
    let filteredMedia = media;
    let filteredTotal = total;
    
    if (userId && !isAdmin) {
      filteredMedia = await accessCheckService.filterMediaByAccess(userId, media, isAdmin);
      // For non-admin users, we can't easily get the total after access filtering
      // So we use the filtered count as an approximation
      // In a production system, you'd want to recalculate the total with access filters
      filteredTotal = filteredMedia.length === media.length ? total : filteredMedia.length;
    } else if (!userId) {
      // CRITICAL FIX: Unauthenticated users can only see public media
      // Filter out restricted media to prevent security leak
      // Pass empty string as userId to trigger unauthenticated user logic
      
      // DEBUG: Log before access filtering
      if (__DEV__) {
        logger.debug('🔒 getAllMedia: Before access filter (unauthenticated)', {
          mediaCount: media.length,
          total,
        });
      }
      
      filteredMedia = await accessCheckService.filterMediaByAccess('', media, false);
      filteredTotal = filteredMedia.length === media.length ? total : filteredMedia.length;
      
      // DEBUG: Log after access filtering
      if (__DEV__) {
        logger.debug('🔒 getAllMedia: After access filter (unauthenticated)', {
          originalCount: media.length,
          filteredCount: filteredMedia.length,
          filteredTotal,
        });
      }
    }
    // For admin users, use the database total directly

    res.json({
      success: true,
      data: {
        media: filteredMedia,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: filteredTotal, // Use the correct total from database (or filtered total for non-admin)
          totalPages: Math.ceil(filteredTotal / limitNum),
        },
      },
    });
  } catch (error) {
    logger.error('Failed to get all media:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve media',
    });
  }
}

// Get single media by ID
// Note: Access check is handled by requireMediaAccess middleware
export async function getMediaById(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const media = await mediaModel.findMediaById(id);

    if (!media) {
      res.status(404).json({
        success: false,
        error: 'Media not found',
      });
      return;
    }

    // Get categories and tags
    const categories = await categoryModel.getCategoriesForMedia(id);
    const tags = await tagModel.getTagsForMedia(id);

    // Increment view count
    await mediaModel.incrementViewCount(id);

    res.json({
      success: true,
      data: {
        media: {
          ...media,
          categories,
          tags,
        },
      },
    });
  } catch (error) {
    logger.error('Failed to get media by ID:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve media',
    });
  }
}

// Update media (admin only)
export async function updateMedia(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { title, description, isPremium, categoryIds, tagIds } = req.body;

    const media = await mediaModel.findMediaById(id);

    if (!media) {
      res.status(404).json({
        success: false,
        error: 'Media not found',
      });
      return;
    }

    // Update media
    const updated = await mediaModel.updateMedia(id, {
      title,
      description,
      isPremium,
    });

    // Update categories
    if (categoryIds) {
      const catIds = Array.isArray(categoryIds) ? categoryIds : [categoryIds];
      await mediaModel.assignCategories(id, catIds);
    }

    // Update tags
    if (tagIds) {
      const tIds = Array.isArray(tagIds) ? tagIds : [tagIds];
      await mediaModel.assignTags(id, tIds);
    }

    res.json({
      success: true,
      message: 'Media updated successfully',
      data: { media: updated },
    });
  } catch (error) {
    logger.error('Failed to update media:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update media',
    });
  }
}

// Delete media (admin only)
export async function deleteMedia(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const media = await mediaModel.findMediaById(id);

    if (!media) {
      res.status(404).json({
        success: false,
        error: 'Media not found',
      });
      return;
    }

    // Delete physical files
    try {
      if (media.type === 'image') {
        await imageService.deleteImage(media.fullResPath);
        if (media.thumbnailPath) await imageService.deleteImage(media.thumbnailPath);
        if (media.lowQualityPath) await imageService.deleteImage(media.lowQualityPath);
      } else if (media.type === 'video') {
        await videoService.deleteVideo(media.fullResPath);
        if (media.thumbnailPath) await imageService.deleteImage(media.thumbnailPath);
        if (media.hlsPlaylistPath) await videoService.deleteHLSDirectory(media.hlsPlaylistPath);
      }
    } catch (fileError) {
      logger.warn('Failed to delete some media files:', fileError);
      // Continue with database deletion even if file deletion fails
    }

    // Delete database record
    await mediaModel.deleteMedia(id);

    res.json({
      success: true,
      message: 'Media deleted successfully',
    });
  } catch (error) {
    logger.error('Failed to delete media:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete media',
    });
  }
}

// Serve media file (with access control)
// Note: Access check is handled by requireMediaAccess middleware
export async function serveMedia(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const media = await mediaModel.findMediaById(id);

    if (!media) {
      res.status(404).json({
        success: false,
        error: 'Media not found',
      });
      return;
    }

    // Access control is handled by requireMediaAccess middleware
    // If we reach here, user has access

    const filePath = path.join(config.upload.uploadPath, media.fullResPath);

    res.sendFile(path.resolve(filePath));
  } catch (error) {
    logger.error('Failed to serve media:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to serve media',
    });
  }
}

// PHASE 1: Generate optimized 120x120 thumbnail for existing media (on-demand migration)
export async function generateOptimizedThumbnail(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const media = await mediaModel.findMediaById(id);

    if (!media) {
      res.status(404).json({
        success: false,
        error: 'Media not found',
      });
      return;
    }

    if (media.type !== 'image') {
      res.status(400).json({
        success: false,
        error: 'Thumbnail generation is only supported for images',
      });
      return;
    }

    // Generate optimized thumbnail (120x120)
    // Prefer existing thumbnail if available, otherwise use original
    const optimizedThumbnailPath = await imageService.ensureOptimizedThumbnail(
      media.fullResPath,
      media.thumbnailPath
    );

    // Update media record with new thumbnail path if it changed
    if (optimizedThumbnailPath !== media.thumbnailPath) {
      await mediaModel.updateMedia(id, {
        thumbnailPath: optimizedThumbnailPath,
      });
    }

    res.json({
      success: true,
      message: 'Optimized thumbnail generated successfully',
      data: {
        thumbnailPath: optimizedThumbnailPath,
      },
    });
  } catch (error) {
    logger.error('Failed to generate optimized thumbnail:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate optimized thumbnail',
    });
  }
}

