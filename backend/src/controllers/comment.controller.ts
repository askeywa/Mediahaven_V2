import { Request, Response } from 'express';
import * as commentModel from '../models/comment.model';
import * as mediaModel from '../models/media.model';
import logger from '../utils/logger';

// Create comment
export async function createComment(req: Request, res: Response): Promise<void> {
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
    const { content, parentId } = req.body;

    if (!content || content.trim().length === 0) {
      res.status(400).json({
        success: false,
        error: 'Comment content is required',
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

    // If parentId provided, verify parent comment exists
    if (parentId) {
      const parent = await commentModel.getCommentById(parentId);
      if (!parent || parent.mediaId !== mediaId) {
        res.status(404).json({
          success: false,
          error: 'Parent comment not found',
        });
        return;
      }
    }

    const comment = await commentModel.createComment({
      userId,
      mediaId,
      content: content.trim(),
      parentId,
    });

    res.status(201).json({
      success: true,
      message: 'Comment created',
      data: { comment },
    });
  } catch (error) {
    logger.error('Failed to create comment:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create comment',
    });
  }
}

// Get comments for media
export async function getComments(req: Request, res: Response): Promise<void> {
  try {
    const { mediaId } = req.params;
    const { page = '1', limit = '50' } = req.query;

    const pageNum = parseInt(page as string);
    const limitNum = parseInt(limit as string);
    const offset = (pageNum - 1) * limitNum;

    const { comments, total } = await commentModel.getCommentsByMedia(
      mediaId,
      limitNum,
      offset
    );

    res.json({
      success: true,
      data: {
        comments,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (error) {
    logger.error('Failed to get comments:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve comments',
    });
  }
}

// Update comment
export async function updateComment(req: Request, res: Response): Promise<void> {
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
    const { content } = req.body;

    if (!content || content.trim().length === 0) {
      res.status(400).json({
        success: false,
        error: 'Comment content is required',
      });
      return;
    }

    const comment = await commentModel.updateComment(id, userId, {
      content: content.trim(),
    });

    if (!comment) {
      res.status(404).json({
        success: false,
        error: 'Comment not found or access denied',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Comment updated',
      data: { comment },
    });
  } catch (error) {
    logger.error('Failed to update comment:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update comment',
    });
  }
}

// Delete comment
export async function deleteComment(req: Request, res: Response): Promise<void> {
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

    const deleted = await commentModel.deleteComment(id, userId);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Comment not found or access denied',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Comment deleted',
    });
  } catch (error) {
    logger.error('Failed to delete comment:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete comment',
    });
  }
}

