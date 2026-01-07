import { Router, Request, Response } from 'express';
import { query } from 'express-validator';
import searchService from '../services/search.service';
import { authorizeAdmin } from '../middleware/auth.middleware';
import logger from '../utils/logger';

const router = Router();

/**
 * Validation error handler
 */
const handleValidationErrors = (req: Request, res: Response, next: any): void => {
  const errors = require('express-validator').validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array(),
    });
    return;
  }
  next();
};

/**
 * GET /api/v1/admin/search
 * Comprehensive search across folders, media, tags, and metadata
 */
router.get(
  '/',
  authorizeAdmin,
  [
    query('q').trim().notEmpty().withMessage('Search query is required'),
    query('types').optional().isArray().withMessage('types must be an array'),
    query('types.*').optional().isIn(['folder', 'media', 'tag']).withMessage('Invalid type'),
    query('folderId').optional().isUUID().withMessage('folderId must be a valid UUID'),
    query('mediaType').optional().isIn(['image', 'video']).withMessage('mediaType must be image or video'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100'),
    query('offset').optional().isInt({ min: 0 }).withMessage('offset must be a non-negative integer'),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const {
        q,
        types,
        folderId,
        mediaType,
        limit = '50',
        offset = '0',
      } = req.query;

      // Parse types array
      let parsedTypes: ('folder' | 'media' | 'tag')[] = ['folder', 'media', 'tag'];
      if (types) {
        if (Array.isArray(types)) {
          parsedTypes = types as ('folder' | 'media' | 'tag')[];
        } else if (typeof types === 'string') {
          parsedTypes = types.split(',') as ('folder' | 'media' | 'tag')[];
        }
      }

      const results = await searchService.search({
        query: q as string,
        types: parsedTypes,
        folderId: folderId as string | undefined,
        mediaType: mediaType as 'image' | 'video' | undefined,
        limit: parseInt(limit as string, 10),
        offset: parseInt(offset as string, 10),
      });

      res.json({
        success: true,
        data: results,
      });
    } catch (error: any) {
      logger.error('Search error:', {
        query: req.query.q,
        error: error.message,
        stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      });
      res.status(500).json({
        success: false,
        error: 'Search failed',
        message: error.message,
      });
    }
  }
);

export default router;

