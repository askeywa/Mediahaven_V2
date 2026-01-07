import { Request, Response } from 'express';
import { promises as fs } from 'fs';
import * as userModel from '../models/user.model';
import imageService from '../services/image.service';
import { uploadProfilePicture } from '../utils/storage';
import logger from '../utils/logger';

// Get user profile
export async function getProfile(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const user = await userModel.findUserById(userId);

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    // Remove sensitive data
    const { passwordHash, mfaSecret, ...safeUser } = user;

    res.json({
      success: true,
      data: { user: safeUser },
    });
  } catch (error) {
    logger.error('Failed to get profile:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve profile',
    });
  }
}

// Update user profile
export async function updateProfile(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { fullName, email } = req.body;

    const updates: Partial<{
      fullName: string;
      email: string;
    }> = {};

    if (fullName) updates.fullName = fullName;
    if (email) updates.email = email;

    if (Object.keys(updates).length === 0) {
      res.status(400).json({
        success: false,
        error: 'No fields to update',
      });
      return;
    }

    const user = await userModel.updateUser(userId, updates);

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    // Remove sensitive data
    const { passwordHash, mfaSecret, ...safeUser } = user;

    res.json({
      success: true,
      message: 'Profile updated',
      data: { user: safeUser },
    });
  } catch (error) {
    logger.error('Failed to update profile:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update profile',
    });
  }
}

// Upload profile picture
export async function uploadProfilePictureHandler(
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

    if (!req.file) {
      res.status(400).json({
        success: false,
        error: 'No file uploaded',
      });
      return;
    }

    // Read uploaded file
    const fileBuffer = await fs.readFile(req.file.path);

    // Optimize and save profile picture
    const profilePath = await imageService.optimizeProfilePicture(
      fileBuffer,
      userId
    );

    // Update user record
    const user = await userModel.updateUser(userId, {
      profilePicturePath: profilePath,
    });

    // Delete temp file
    await fs.unlink(req.file.path);

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    // Remove sensitive data
    const { passwordHash, mfaSecret, ...safeUser } = user;

    res.json({
      success: true,
      message: 'Profile picture uploaded',
      data: { user: safeUser },
    });
  } catch (error) {
    logger.error('Failed to upload profile picture:', error);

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
      error: 'Failed to upload profile picture',
    });
  }
}

// Get user statistics
export async function getUserStats(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    // Import models dynamically to avoid circular dependencies
    const favoriteModel = await import('../models/favorite.model');
    const collectionModel = await import('../models/collection.model');
    const watchHistoryModel = await import('../models/watch-history.model');

    // Get counts
    const [favoritesResult, collectionsResult, historyResult] = await Promise.all([
      favoriteModel.getUserFavorites(userId, 1, 0),
      collectionModel.getUserCollections(userId),
      watchHistoryModel.getWatchHistory(userId, 1, 0),
    ]);

    res.json({
      success: true,
      data: {
        stats: {
          favoritesCount: favoritesResult.total,
          collectionsCount: collectionsResult.length,
          watchHistoryCount: historyResult.total,
        },
      },
    });
  } catch (error) {
    logger.error('Failed to get user stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve user statistics',
    });
  }
}

// Export upload middleware
export { uploadProfilePicture };

