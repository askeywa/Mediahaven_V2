import { Request, Response } from 'express';
import * as collectionModel from '../models/collection.model';
import * as mediaModel from '../models/media.model';
import logger from '../utils/logger';

// Create collection
export async function createCollection(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { name, description, isPrivate } = req.body;

    if (!name || name.trim().length === 0) {
      res.status(400).json({
        success: false,
        error: 'Collection name is required',
      });
      return;
    }

    const collection = await collectionModel.createCollection({
      userId,
      name: name.trim(),
      description,
      isPrivate,
    });

    res.status(201).json({
      success: true,
      message: 'Collection created',
      data: { collection },
    });
  } catch (error) {
    logger.error('Failed to create collection:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create collection',
    });
  }
}

// Get user collections
export async function getUserCollections(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const collections = await collectionModel.getUserCollections(userId);

    res.json({
      success: true,
      data: { collections },
    });
  } catch (error) {
    logger.error('Failed to get user collections:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve collections',
    });
  }
}

// Get collection by ID
export async function getCollectionById(req: Request, res: Response): Promise<void> {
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

    const collection = await collectionModel.getCollectionById(id, userId);

    if (!collection) {
      res.status(404).json({
        success: false,
        error: 'Collection not found',
      });
      return;
    }

    res.json({
      success: true,
      data: { collection },
    });
  } catch (error) {
    logger.error('Failed to get collection:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve collection',
    });
  }
}

// Update collection
export async function updateCollection(req: Request, res: Response): Promise<void> {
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
    const { name, description, isPrivate } = req.body;

    const collection = await collectionModel.updateCollection(id, userId, {
      name,
      description,
      isPrivate,
    });

    if (!collection) {
      res.status(404).json({
        success: false,
        error: 'Collection not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Collection updated',
      data: { collection },
    });
  } catch (error) {
    logger.error('Failed to update collection:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update collection',
    });
  }
}

// Delete collection
export async function deleteCollection(req: Request, res: Response): Promise<void> {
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

    const deleted = await collectionModel.deleteCollection(id, userId);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Collection not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Collection deleted',
    });
  } catch (error) {
    logger.error('Failed to delete collection:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete collection',
    });
  }
}

// Add item to collection
export async function addItemToCollection(req: Request, res: Response): Promise<void> {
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
    const { mediaId } = req.body;

    if (!mediaId) {
      res.status(400).json({
        success: false,
        error: 'Media ID is required',
      });
      return;
    }

    // Verify media exists
    const media = await mediaModel.findMediaById(mediaId);
    if (!media) {
      res.status(404).json({
        success: false,
        error: 'Media not found',
      });
      return;
    }

    const item = await collectionModel.addItemToCollection(id, mediaId, userId);

    res.json({
      success: true,
      message: 'Item added to collection',
      data: { item },
    });
  } catch (error) {
    logger.error('Failed to add item to collection:', error);
    if (error instanceof Error && error.message.includes('not found')) {
      res.status(404).json({
        success: false,
        error: error.message,
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: 'Failed to add item to collection',
    });
  }
}

// Remove item from collection
export async function removeItemFromCollection(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { id, mediaId } = req.params;

    const deleted = await collectionModel.removeItemFromCollection(
      id,
      mediaId,
      userId
    );

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Item or collection not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Item removed from collection',
    });
  } catch (error) {
    logger.error('Failed to remove item from collection:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to remove item from collection',
    });
  }
}

// Get collection items
export async function getCollectionItems(req: Request, res: Response): Promise<void> {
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
    const { page = '1', limit = '50' } = req.query;

    const pageNum = parseInt(page as string);
    const limitNum = parseInt(limit as string);
    const offset = (pageNum - 1) * limitNum;

    const { items, total } = await collectionModel.getCollectionItems(
      id,
      userId,
      limitNum,
      offset
    );

    // Get full media details for each item
    // FIX: Filter out items where media has been deleted (orphaned collection items)
    const itemsWithMedia = await Promise.all(
      items.map(async (item) => {
        // FIX: Handle both snake_case (from DB) and camelCase (from model)
        const mediaId = (item as any).media_id || item.mediaId;
        if (!mediaId) {
          logger.warn(`⚠️ Collection item missing mediaId: ${JSON.stringify(item)}`);
          return null;
        }
        
        const media = await mediaModel.findMediaById(mediaId);
        if (!media) {
          // Media was deleted but collection item still exists - log warning
          logger.warn(`⚠️ Orphaned collection item detected: item ${item.id} references deleted media ${mediaId}`);
          return null; // Mark for filtering
        }
        return {
          ...item,
          media,
        };
      })
    );

    // Filter out null entries (orphaned collection items)
    const validItems = itemsWithMedia.filter((item): item is NonNullable<typeof item> => item !== null);

    res.json({
      success: true,
      data: {
        items: validItems,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total, // Keep original total (includes orphaned)
          totalPages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (error) {
    logger.error('Failed to get collection items:', error);
    if (error instanceof Error && error.message.includes('not found')) {
      res.status(404).json({
        success: false,
        error: error.message,
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve collection items',
    });
  }
}

