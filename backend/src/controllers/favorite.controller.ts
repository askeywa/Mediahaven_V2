import { Request, Response } from 'express';
import * as favoriteModel from '../models/favorite.model';
import * as mediaModel from '../models/media.model';
import logger from '../utils/logger';

// Add to favorites
export async function addFavorite(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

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

    const favorite = await favoriteModel.addFavorite(userId, mediaId);

    res.json({
      success: true,
      message: 'Added to favorites',
      data: { favorite },
    });
  } catch (error) {
    logger.error('Failed to add favorite:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to add favorite',
    });
  }
}

// Remove from favorites
export async function removeFavorite(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { mediaId } = req.params;

    const deleted = await favoriteModel.removeFavorite(userId, mediaId);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Favorite not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Removed from favorites',
    });
  } catch (error) {
    logger.error('Failed to remove favorite:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to remove favorite',
    });
  }
}

// Get user favorites
export async function getUserFavorites(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { page = '1', limit = '20' } = req.query;
    const pageNum = parseInt(page as string);
    const limitNum = parseInt(limit as string);
    const offset = (pageNum - 1) * limitNum;

    const { favorites, total } = await favoriteModel.getUserFavorites(
      userId,
      limitNum,
      offset
    );

    // Get full media details for each favorite
    // FIX: Filter out favorites where media has been deleted (orphaned favorites)
    const favoritesWithMedia = await Promise.all(
      favorites.map(async (favorite) => {
        // FIX: Handle both snake_case (from DB) and camelCase (from model)
        const mediaId = (favorite as any).media_id || favorite.mediaId;
        if (!mediaId) {
          logger.warn(`⚠️ Favorite missing mediaId: ${JSON.stringify(favorite)}`);
          return null;
        }
        
        const media = await mediaModel.findMediaById(mediaId);
        if (!media) {
          // Media was deleted but favorite still exists - log warning
          logger.warn(`⚠️ Orphaned favorite detected: favorite ${favorite.id} references deleted media ${mediaId}`);
          return null; // Mark for filtering
        }
        return {
          ...favorite,
          media,
        };
      })
    );

    // Filter out null entries (orphaned favorites)
    const validFavorites = favoritesWithMedia.filter((fav): fav is NonNullable<typeof fav> => fav !== null);

    res.json({
      success: true,
      data: {
        favorites: validFavorites,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total, // Keep original total (includes orphaned)
          totalPages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (error) {
    logger.error('Failed to get user favorites:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve favorites',
    });
  }
}

// Check if media is favorited
export async function checkFavorite(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { mediaId } = req.params;

    const isFavorite = await favoriteModel.isFavorite(userId, mediaId);

    res.json({
      success: true,
      data: { isFavorite },
    });
  } catch (error) {
    logger.error('Failed to check favorite:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to check favorite status',
    });
  }
}

