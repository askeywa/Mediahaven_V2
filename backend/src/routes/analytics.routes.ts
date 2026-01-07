import { Router, Request, Response, NextFunction } from 'express';
import { analyticsService } from '../services/analytics.service';
import { authorizeAdmin } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/rbac.middleware';
import { param, query, body, validationResult } from 'express-validator';
import logger from '../utils/logger';
import pool from '../config/database';

const router = Router();

// All routes require admin authentication
router.use(authorizeAdmin);
router.use(requirePermission('analytics:view'));

// Validation middleware
const handleValidationErrors = (req: Request, res: Response, next: NextFunction): void => {
  const errors = validationResult(req);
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
 * GET /api/v1/admin/analytics/overview
 * Get dashboard overview analytics
 */
router.get(
  '/overview',
  [
    query('period').optional().isIn(['7d', '30d', '90d']).withMessage('Period must be 7d, 30d, or 90d'),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const period = (req.query.period as '7d' | '30d' | '90d') || '30d';
      const analytics = await analyticsService.getOverviewAnalytics(period);

      res.json({
        success: true,
        data: analytics,
      });
    } catch (error: any) {
      logger.error('Error getting overview analytics:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get overview analytics',
      });
    }
  }
);

/**
 * GET /api/v1/admin/analytics/folders/:id
 * Get folder analytics
 */
router.get(
  '/folders/:id',
  [
    param('id').isUUID(),
    query('period').optional().isIn(['7d', '30d', '90d', 'custom']),
    query('startDate').optional().isISO8601(),
    query('endDate').optional().isISO8601(),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const folderId = req.params.id;
      const period = (req.query.period as '7d' | '30d' | '90d' | 'custom') || '30d';
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;

      const analytics = await analyticsService.getFolderAnalytics(
        folderId,
        period,
        startDate,
        endDate
      );

      res.json({
        success: true,
        data: analytics,
      });
    } catch (error: any) {
      logger.error('Error getting folder analytics:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get folder analytics',
      });
    }
  }
);

/**
 * GET /api/v1/admin/analytics/media/:id
 * Get media analytics
 */
router.get(
  '/media/:id',
  [
    param('id').isUUID(),
    query('period').optional().isIn(['7d', '30d', '90d', 'custom']),
    query('startDate').optional().isISO8601(),
    query('endDate').optional().isISO8601(),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const mediaId = req.params.id;
      const period = (req.query.period as '7d' | '30d' | '90d' | 'custom') || '30d';
      const startDate = req.query.startDate ? new Date(req.query.startDate as string) : undefined;
      const endDate = req.query.endDate ? new Date(req.query.endDate as string) : undefined;

      const analytics = await analyticsService.getMediaAnalytics(
        mediaId,
        period,
        startDate,
        endDate
      );

      res.json({
        success: true,
        data: analytics,
      });
    } catch (error: any) {
      logger.error('Error getting media analytics:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get media analytics',
      });
    }
  }
);

/**
 * GET /api/v1/admin/analytics/trending
 * Get trending content
 */
router.get(
  '/trending',
  [
    query('period').optional().isIn(['7d', '30d', '90d']),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const period = (req.query.period as '7d' | '30d' | '90d') || '30d';
      const limit = parseInt(req.query.limit as string) || 10;

      const overview = await analyticsService.getOverviewAnalytics(period);
      const trending = overview.trending.slice(0, limit);

      // Enrich with resource details
      const enrichedTrending = await Promise.all(
        trending.map(async (item: any) => {
          if (item.resourceType === 'folder') {
            const folderResult = await pool.query(
              'SELECT id, name, slug FROM folders WHERE id = $1',
              [item.resourceId]
            );
            return {
              ...item,
              name: folderResult.rows[0]?.name,
              slug: folderResult.rows[0]?.slug,
            };
          } else {
            const mediaResult = await pool.query(
              'SELECT id, title, thumbnail_path FROM media_content WHERE id = $1',
              [item.resourceId]
            );
            return {
              ...item,
              title: mediaResult.rows[0]?.title,
              thumbnailPath: mediaResult.rows[0]?.thumbnail_path,
            };
          }
        })
      );

      res.json({
        success: true,
        data: enrichedTrending,
      });
    } catch (error: any) {
      logger.error('Error getting trending content:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get trending content',
      });
    }
  }
);

/**
 * POST /api/v1/admin/analytics/record-view
 * Record a view event (can be called from frontend)
 */
router.post(
  '/record-view',
  [
    body('resourceType').isIn(['folder', 'media']),
    body('resourceId').isUUID(),
    body('eventType').optional().isIn(['view', 'download', 'share']),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const { resourceType, resourceId, eventType = 'view' } = req.body;
      const userId = req.user?.userType === 'user' ? req.user.id : null;
      const userTier = req.user?.userType === 'user' ? 'premium' : null; // TODO: Get actual tier

      await analyticsService.recordViewEvent(
        resourceType,
        resourceId,
        userId,
        userTier,
        eventType,
        {
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        }
      );

      res.json({
        success: true,
        message: 'View event recorded',
      });
    } catch (error: any) {
      logger.error('Error recording view event:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to record view event',
      });
    }
  }
);

export default router;

