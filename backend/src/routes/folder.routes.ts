import { Router, Request, Response, NextFunction } from 'express';
import { folderService } from '../services/folder.service';
import { mediaBulkService } from '../services/media-bulk.service';
import { authorizeAdmin } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/rbac.middleware';
import { folderOperationsLimiter } from '../middleware/security.middleware';
import { body, param, query, validationResult } from 'express-validator';
import logger from '../utils/logger';

const router = Router();

// All routes require admin authentication
router.use(authorizeAdmin);
router.use(folderOperationsLimiter);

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
// BASIC CRUD OPERATIONS
// ============================================================================

/**
 * GET /api/v1/admin/folders
 * Get folder tree
 */
router.get(
  '/',
  requirePermission('folder:read'),
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      const tree = await folderService.getFolderTree(adminId);

      res.json({
        success: true,
        data: tree,
      });
    } catch (error: any) {
      logger.error('Error getting folder tree:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get folder tree',
      });
    }
  }
);

/**
 * GET /api/v1/admin/folders/:id
 * Get folder details
 */
router.get(
  '/:id',
  requirePermission('folder:read'),
  param('id').isUUID(),
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const folder = await folderService.getFolderById(req.params.id);

      if (!folder) {
        return res.status(404).json({
          success: false,
          error: 'Folder not found',
        });
      }

      res.json({
        success: true,
        data: folder,
      });
      return;
    } catch (error: any) {
      logger.error('Error getting folder:', {
        folderId: req.params.id,
        error: error.message,
        stack: error.stack,
      });
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to get folder',
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      });
      return;
    }
  }
);

/**
 * POST /api/v1/admin/folders
 * Create folder
 */
router.post(
  '/',
  requirePermission('folder:create'),
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('description').optional().isString(),
    body('parentId').optional().custom((value) => {
      if (value === null || value === undefined || value === '') {
        return true; // Allow null/empty
      }
      // If provided, must be valid UUID
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      return uuidRegex.test(value);
    }).withMessage('parentId must be a valid UUID or empty'),
    body('visibility').optional().isIn(['public', 'premium', 'hidden', 'restricted']),
    body('allowedUserTiers').optional().isArray(),
    body('color').optional().matches(/^#[0-9A-Fa-f]{6}$/),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      const folder = await folderService.createFolder(req.body, adminId);

      res.status(201).json({
        success: true,
        message: 'Folder created successfully',
        data: folder,
      });
    } catch (error: any) {
      logger.error('Error creating folder:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to create folder',
      });
    }
  }
);

/**
 * PUT /api/v1/admin/folders/:id
 * Update folder
 */
router.put(
  '/:id',
  requirePermission('folder:update'),
  [
    param('id').isUUID(),
    body('name').optional().trim().notEmpty().withMessage('Name cannot be empty if provided'),
    body('description').optional().isString(),
    body('parentId').optional().custom((value) => {
      if (value === null || value === undefined || value === '') {
        return true; // Allow null/empty
      }
      // If provided, must be valid UUID
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      return uuidRegex.test(value);
    }).withMessage('parentId must be a valid UUID or empty'),
    body('visibility').optional().isIn(['public', 'premium', 'hidden', 'restricted', 'archived']),
    body('allowedUserTiers').optional().isArray(),
    body('color').optional().custom((value) => {
      if (value === null || value === undefined || value === '') {
        return true; // Allow null/empty
      }
      // If provided, must match hex color pattern
      return /^#[0-9A-Fa-f]{6}$/.test(value);
    }).withMessage('Color must be a valid hex color (e.g., #FF0000) or empty'),
    body('defaultSortField').optional().isString(),
    body('defaultSortDirection').optional().isIn(['ASC', 'DESC']),
    body('scheduledVisibleAt').optional().isISO8601().toDate(),
    body('scheduledHiddenAt').optional().isISO8601().toDate(),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      const folder = await folderService.updateFolder(req.params.id, req.body, adminId);

      res.json({
        success: true,
        message: 'Folder updated successfully',
        data: folder,
      });
      return;
    } catch (error: any) {
      logger.error('Error updating folder:', error);
      res.status(400).json({
        success: false,
        error: error.message || 'Failed to update folder',
      });
      return;
    }
  }
);

/**
 * DELETE /api/v1/admin/folders/:id
 * Delete folder (soft delete)
 */
router.delete(
  '/:id',
  requirePermission('folder:delete'),
  param('id').isUUID(),
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      await folderService.deleteFolder(req.params.id, adminId);

      res.json({
        success: true,
        message: 'Folder deleted successfully',
      });
    } catch (error: any) {
      logger.error('Error deleting folder:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to delete folder',
      });
    }
  }
);

// ============================================================================
// ORDERING & MOVING
// ============================================================================

/**
 * POST /api/v1/admin/folders/reorder
 * Batch reorder folders
 */
router.post(
  '/reorder',
  requirePermission('folder:update'),
  [
    body('folderOrders').isArray().withMessage('folderOrders must be an array'),
    body('folderOrders.*.folderId').isUUID(),
    body('folderOrders.*.displayOrder').isInt({ min: 0 }),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      await folderService.reorderFolders(req.body.folderOrders, adminId);

      res.json({
        success: true,
        message: 'Folders reordered successfully',
      });
    } catch (error: any) {
      logger.error('Error reordering folders:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to reorder folders',
      });
    }
  }
);

/**
 * PUT /api/v1/admin/folders/:id/move
 * Move folder to new parent
 */
router.put(
  '/:id/move',
  requirePermission('folder:update'),
  [
    param('id').isUUID(),
    body('newParentId').optional().isUUID().withMessage('newParentId must be UUID or null'),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      await folderService.bulkMove([req.params.id], req.body.newParentId || null, adminId);

      res.json({
        success: true,
        message: 'Folder moved successfully',
      });
    } catch (error: any) {
      logger.error('Error moving folder:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to move folder',
      });
    }
  }
);

// ============================================================================
// BULK OPERATIONS
// ============================================================================

/**
 * POST /api/v1/admin/folders/bulk-move
 * Move multiple folders
 */
router.post(
  '/bulk-move',
  requirePermission('folder:update'),
  [
    body('folderIds').isArray().withMessage('folderIds must be an array'),
    body('folderIds.*').isUUID(),
    body('newParentId').optional().isUUID(),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      await folderService.bulkMove(req.body.folderIds, req.body.newParentId || null, adminId);

      res.json({
        success: true,
        message: 'Folders moved successfully',
      });
    } catch (error: any) {
      logger.error('Error bulk moving folders:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to move folders',
      });
    }
  }
);

// ============================================================================
// ARCHIVING
// ============================================================================

/**
 * POST /api/v1/admin/folders/:id/archive
 * Archive folder
 */
router.post(
  '/:id/archive',
  requirePermission('folder:archive'),
  param('id').isUUID(),
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      await folderService.archiveFolder(req.params.id, adminId);

      res.json({
        success: true,
        message: 'Folder archived successfully',
      });
    } catch (error: any) {
      logger.error('Error archiving folder:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to archive folder',
      });
    }
  }
);

/**
 * POST /api/v1/admin/folders/:id/restore
 * Restore folder from archive
 */
router.post(
  '/:id/restore',
  requirePermission('folder:archive'),
  param('id').isUUID(),
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      await folderService.restoreFolder(req.params.id, adminId);

      res.json({
        success: true,
        message: 'Folder restored successfully',
      });
    } catch (error: any) {
      logger.error('Error restoring folder:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to restore folder',
      });
    }
  }
);

/**
 * GET /api/v1/admin/folders/archived
 * List archived folders
 */
router.get(
  '/archived',
  requirePermission('folder:read'),
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      const folders = await folderService.getArchivedFolders(adminId);

      res.json({
        success: true,
        data: folders,
      });
    } catch (error: any) {
      logger.error('Error getting archived folders:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get archived folders',
      });
    }
  }
);

// ============================================================================
// PERMISSIONS
// ============================================================================

/**
 * POST /api/v1/admin/folders/:id/inherit
 * Apply permissions to all children
 */
router.post(
  '/:id/inherit',
  requirePermission('permissions:manage'),
  param('id').isUUID(),
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      await folderService.applyPermissionsToChildren(req.params.id, adminId);

      res.json({
        success: true,
        message: 'Permissions applied to children successfully',
      });
    } catch (error: any) {
      logger.error('Error applying permissions:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to apply permissions',
      });
    }
  }
);

/**
 * GET /api/v1/admin/folders/:id/media
 * Get media in folder (with sorting)
 */
router.get(
  '/:id/media',
  requirePermission('folder:read'),
  [
    param('id').isUUID(),
    query('sortField').optional().isIn(['name', 'created_at', 'updated_at', 'file_size', 'exif_date_taken']),
    query('sortDirection').optional().isIn(['ASC', 'DESC']),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const folderId = req.params.id;
      const sortField = (req.query.sortField as string) || 'created_at';
      const sortDirection = (req.query.sortDirection as 'ASC' | 'DESC') || 'DESC';

      const media = await mediaBulkService.getMediaSorted(folderId, sortField, sortDirection);

      res.json({
        success: true,
        data: media,
      });
    } catch (error: any) {
      logger.error('Error getting folder media:', {
        folderId: req.params.id,
        error: error.message,
        stack: error.stack,
      });
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to get folder media',
        details: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      });
      return;
    }
  }
);

export default router;

