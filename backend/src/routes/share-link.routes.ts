import { Router, Request, Response, NextFunction } from 'express';
import { shareLinkService } from '../services/share-link.service';
import { authorizeAdmin } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/rbac.middleware';
import { optionalAuth } from '../middleware/auth.middleware';
import { body, param, validationResult } from 'express-validator';
import logger from '../utils/logger';
import pool from '../config/database';

const router = Router();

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

// ============================================================================
// ADMIN ROUTES (Require Authentication)
// ============================================================================

/**
 * POST /api/v1/admin/folders/:id/share
 * Create share link for folder
 */
router.post(
  '/admin/folders/:id/share',
  authorizeAdmin,
  requirePermission('share:create'),
  [
    param('id').isUUID(),
    body('expiresAt').isISO8601().withMessage('expiresAt must be a valid ISO 8601 date'),
    body('maxUses').optional().isInt({ min: 1 }),
    body('password').optional().isString().isLength({ min: 4 }),
    body('canDownload').optional().isBoolean(),
    body('canViewSubfolder').optional().isBoolean(),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      const folderId = req.params.id;
      const { expiresAt, maxUses, password, canDownload, canViewSubfolder } = req.body;

      const shareLink = await shareLinkService.createShareLink(
        {
          folderId,
          expiresAt: new Date(expiresAt),
          maxUses,
          password,
          canDownload,
          canViewSubfolder,
        },
        adminId
      );

      res.status(201).json({
        success: true,
        message: 'Share link created successfully',
        data: shareLink,
      });
    } catch (error: any) {
      logger.error('Error creating share link:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to create share link',
      });
    }
  }
);

/**
 * GET /api/v1/admin/folders/:id/shares
 * List all share links for a folder
 */
router.get(
  '/admin/folders/:id/shares',
  authorizeAdmin,
  requirePermission('share:create'),
  [param('id').isUUID()],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      const folderId = req.params.id;

      const shareLinks = await shareLinkService.getShareLinksByFolder(folderId, adminId);

      res.json({
        success: true,
        data: shareLinks,
      });
    } catch (error: any) {
      logger.error('Error getting share links:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get share links',
      });
    }
  }
);

/**
 * DELETE /api/v1/admin/shares/:shareId
 * Delete share link
 */
router.delete(
  '/admin/shares/:shareId',
  authorizeAdmin,
  requirePermission('share:create'),
  [param('shareId').isUUID()],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      const shareId = req.params.shareId;

      await shareLinkService.deleteShareLink(shareId, adminId);

      res.json({
        success: true,
        message: 'Share link deleted successfully',
      });
    } catch (error: any) {
      logger.error('Error deleting share link:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to delete share link',
      });
    }
  }
);

// ============================================================================
// PUBLIC ROUTES (No Authentication Required)
// ============================================================================

/**
 * GET /api/v1/public/shared/:token
 * Access shared folder (public)
 */
router.get(
  '/public/shared/:token',
  [param('token').isLength({ min: 32, max: 64 })],
  handleValidationErrors,
  optionalAuth,
  async (req: Request, res: Response) => {
    try {
      const token = req.params.token;
      const ipAddress = req.ip;

      // Check if password is required
      const shareLink = await shareLinkService.getShareLinkByToken(token);

      if (!shareLink) {
        return res.status(404).json({
          success: false,
          error: 'Share link not found or expired',
        });
      }

      // Check if password is required
      const hasPasswordResult = await pool.query(
        'SELECT password_hash IS NOT NULL as has_password FROM folder_share_links WHERE token = $1',
        [token]
      );

      if (hasPasswordResult.rows[0]?.has_password) {
        return res.status(401).json({
          success: false,
          error: 'Password required',
          requiresPassword: true,
        });
      }

      // Record access
      const { canAccess } = await shareLinkService.recordAccess(token, ipAddress);

      if (!canAccess) {
        return res.status(403).json({
          success: false,
          error: 'Access denied',
        });
      }

      // Get folder content
      const content = await shareLinkService.getFolderContentByShareLink(token);

      if (!content) {
        return res.status(404).json({
          success: false,
          error: 'Folder not found',
        });
      }

      res.json({
        success: true,
        data: content,
      });
      return;
    } catch (error: any) {
      logger.error('Error accessing shared folder:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to access shared folder',
      });
      return;
    }
  }
);

/**
 * POST /api/v1/public/shared/:token/verify
 * Verify password for protected share link
 */
router.post(
  '/public/shared/:token/verify',
  [
    param('token').isLength({ min: 32, max: 64 }),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  handleValidationErrors,
  optionalAuth,
  async (req: Request, res: Response) => {
    try {
      const token = req.params.token;
      const { password } = req.body;
      const ipAddress = req.ip;

      const isValid = await shareLinkService.verifyPassword(token, password);

      if (!isValid) {
        return res.status(401).json({
          success: false,
          error: 'Invalid password',
        });
      }

      // Record access
      const { canAccess } = await shareLinkService.recordAccess(token, ipAddress);

      if (!canAccess) {
        return res.status(403).json({
          success: false,
          error: 'Access denied',
        });
      }

      // Get folder content
      const content = await shareLinkService.getFolderContentByShareLink(token);

      if (!content) {
        return res.status(404).json({
          success: false,
          error: 'Folder not found',
        });
      }

      res.json({
        success: true,
        data: content,
      });
      return;
    } catch (error: any) {
      logger.error('Error verifying share link password:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to verify password',
      });
      return;
    }
  }
);

export default router;
