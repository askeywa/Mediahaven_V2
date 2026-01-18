import { Request, Response } from 'express';
import * as folderModel from '../models/folder.model';
import logger from '../utils/logger';

/**
 * Create folder
 */
export async function createFolder(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { name, parentFolderId } = req.body;

    const trimmedName = name?.trim();
    if (!trimmedName || trimmedName.length === 0) {
      res.status(400).json({
        success: false,
        error: 'Folder name is required',
      });
      return;
    }
    
    if (trimmedName.length > 255) {
      res.status(400).json({
        success: false,
        error: 'Folder name must be 255 characters or less',
      });
      return;
    }

    const folder = await folderModel.createFolder({
      userId,
      name: trimmedName,
      parentFolderId: parentFolderId || null,
    });

    res.status(201).json({
      success: true,
      message: 'Folder created',
      data: { folder },
    });
  } catch (error: any) {
    logger.error('Failed to create folder:', error);
    const statusCode = error.message.includes('already exists') || 
                       error.message.includes('depth') ||
                       error.message.includes('not found') ||
                       error.message.includes('denied') ? 400 : 500;
    res.status(statusCode).json({
      success: false,
      error: error.message || 'Failed to create folder',
    });
  }
}

/**
 * Get user folders (tree structure)
 */
export async function getUserFolders(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const tree = await folderModel.getFolderTree(userId);

    res.json({
      success: true,
      data: { folders: tree },
    });
  } catch (error) {
    logger.error('Failed to get user folders:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve folders',
    });
  }
}

/**
 * Get folder by ID
 */
export async function getFolderById(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { id } = req.params;
    const folder = await folderModel.getFolderById(id, userId);

    if (!folder) {
      res.status(404).json({
        success: false,
        error: 'Folder not found',
      });
      return;
    }

    // Get image count
    const imageCount = await folderModel.getFolderImageCount(id);

    res.json({
      success: true,
      data: { 
        folder: {
          ...folder,
          imageCount,
        },
      },
    });
  } catch (error) {
    logger.error('Failed to get folder by ID:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve folder',
    });
  }
}

/**
 * Update folder
 */
export async function updateFolder(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { id } = req.params;
    const { name, parentFolderId } = req.body;

    const folder = await folderModel.updateFolder(id, userId, {
      name,
      parentFolderId,
    });

    if (!folder) {
      res.status(404).json({
        success: false,
        error: 'Folder not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Folder updated',
      data: { folder },
    });
  } catch (error: any) {
    logger.error('Failed to update folder:', error);
    const statusCode = error.message.includes('already exists') || 
                       error.message.includes('depth') ||
                       error.message.includes('circular') ||
                       error.message.includes('not found') ||
                       error.message.includes('denied') ? 400 : 500;
    res.status(statusCode).json({
      success: false,
      error: error.message || 'Failed to update folder',
    });
  }
}

/**
 * Delete folder
 */
export async function deleteFolder(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { id } = req.params;
    const deleted = await folderModel.deleteFolder(id, userId);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Folder not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Folder deleted. All images have been returned to Home.',
    });
  } catch (error) {
    logger.error('Failed to delete folder:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete folder',
    });
  }
}

/**
 * Get images in folder
 */
export async function getFolderMedia(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { id } = req.params;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const offset = (page - 1) * limit;

    const result = await folderModel.getFolderMedia(id, userId, limit, offset);

    res.json({
      success: true,
      data: {
        media: result.media,
        pagination: {
          page,
          limit,
          total: result.total,
          totalPages: Math.ceil(result.total / limit),
        },
      },
    });
  } catch (error: any) {
    logger.error('Failed to get folder media:', error);
    const statusCode = error.message.includes('not found') || 
                       error.message.includes('denied') ? 404 : 500;
    res.status(statusCode).json({
      success: false,
      error: error.message || 'Failed to retrieve folder media',
    });
  }
}

/**
 * Move images to folder
 */
export async function moveImagesToFolder(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { mediaIds, folderId } = req.body;

    // Debug logging
    logger.info('Move images request:', {
      userId,
      folderId,
      mediaIdsCount: Array.isArray(mediaIds) ? mediaIds.length : 0,
      mediaIds: Array.isArray(mediaIds) ? mediaIds.slice(0, 10) : 'not an array', // Log first 10
    });

    if (!Array.isArray(mediaIds) || mediaIds.length === 0) {
      res.status(400).json({
        success: false,
        error: 'mediaIds array is required',
      });
      return;
    }

    if (!folderId) {
      res.status(400).json({
        success: false,
        error: 'folderId is required',
      });
      return;
    }

    await folderModel.moveImagesToFolder(mediaIds, folderId, userId);

    logger.info(`✅ Successfully moved ${mediaIds.length} images to folder ${folderId}`);

    res.json({
      success: true,
      message: `${mediaIds.length} image(s) moved to folder`,
    });
  } catch (error: any) {
    logger.error('Failed to move images to folder:', error);
    const statusCode = error.message.includes('not found') || 
                       error.message.includes('denied') ? 400 : 500;
    res.status(statusCode).json({
      success: false,
      error: error.message || 'Failed to move images',
    });
  }
}

/**
 * Copy images to folder
 */
export async function copyImagesToFolder(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { mediaIds, folderId } = req.body;

    if (!Array.isArray(mediaIds) || mediaIds.length === 0) {
      res.status(400).json({
        success: false,
        error: 'mediaIds array is required',
      });
      return;
    }

    if (!folderId) {
      res.status(400).json({
        success: false,
        error: 'folderId is required',
      });
      return;
    }

    await folderModel.copyImagesToFolder(mediaIds, folderId, userId);

    res.json({
      success: true,
      message: `${mediaIds.length} image(s) copied to folder`,
    });
  } catch (error: any) {
    logger.error('Failed to copy images to folder:', error);
    const statusCode = error.message.includes('not found') || 
                       error.message.includes('denied') ? 400 : 500;
    res.status(statusCode).json({
      success: false,
      error: error.message || 'Failed to copy images',
    });
  }
}

/**
 * Remove images from folder
 */
export async function removeImagesFromFolder(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { mediaIds, folderId } = req.body;

    if (!Array.isArray(mediaIds) || mediaIds.length === 0) {
      res.status(400).json({
        success: false,
        error: 'mediaIds array is required',
      });
      return;
    }

    if (!folderId) {
      res.status(400).json({
        success: false,
        error: 'folderId is required',
      });
      return;
    }

    await folderModel.removeImagesFromFolder(mediaIds, folderId, userId);

    res.json({
      success: true,
      message: `${mediaIds.length} image(s) removed from folder`,
    });
  } catch (error: any) {
    logger.error('Failed to remove images from folder:', error);
    const statusCode = error.message.includes('not found') || 
                       error.message.includes('denied') ? 400 : 500;
    res.status(statusCode).json({
      success: false,
      error: error.message || 'Failed to remove images',
    });
  }
}

