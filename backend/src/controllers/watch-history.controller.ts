import { Request, Response } from 'express';
import * as watchHistoryModel from '../models/watch-history.model';
import * as mediaModel from '../models/media.model';
import logger from '../utils/logger';

// Update watch history
export async function updateWatchHistory(req: Request, res: Response): Promise<void> {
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
    const { watchPosition, watchDuration, completed } = req.body;

    const history = await watchHistoryModel.updateWatchHistory(userId, mediaId, {
      watchPosition,
      watchDuration,
      completed,
    });

    res.json({
      success: true,
      message: 'Watch history updated',
      data: { history },
    });
  } catch (error) {
    logger.error('Failed to update watch history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update watch history',
    });
  }
}

// Get user watch history
export async function getWatchHistory(req: Request, res: Response): Promise<void> {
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

    const { history, total } = await watchHistoryModel.getWatchHistory(
      userId,
      limitNum,
      offset
    );

    // Get full media details for each history entry
    const historyWithMedia = await Promise.all(
      history.map(async (entry) => {
        const media = await mediaModel.findMediaById(entry.mediaId);
        return {
          ...entry,
          media,
        };
      })
    );

    res.json({
      success: true,
      data: {
        history: historyWithMedia,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (error) {
    logger.error('Failed to get watch history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve watch history',
    });
  }
}

// Get watch position for specific media
export async function getWatchPosition(req: Request, res: Response): Promise<void> {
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

    const history = await watchHistoryModel.getWatchPosition(userId, mediaId);

    res.json({
      success: true,
      data: { history: history || null },
    });
  } catch (error) {
    logger.error('Failed to get watch position:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve watch position',
    });
  }
}

// Clear watch history
export async function clearWatchHistory(req: Request, res: Response): Promise<void> {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    await watchHistoryModel.clearWatchHistory(userId);

    res.json({
      success: true,
      message: 'Watch history cleared',
    });
  } catch (error) {
    logger.error('Failed to clear watch history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to clear watch history',
    });
  }
}

