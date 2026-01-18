import { Router, Request, Response, NextFunction } from 'express';
import { mediaBulkService } from '../services/media-bulk.service';
import { authorizeAdmin } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/rbac.middleware';
import { validateUploadedFiles } from '../middleware/fileValidation.middleware';
import { uploadRateLimiter } from '../middleware/security.middleware';
import { uploadMedia } from '../utils/storage';
import { body, param, query, validationResult } from 'express-validator';
import logger from '../utils/logger';
import config from '../config/environment';

const router = Router();

// All routes require admin authentication
router.use(authorizeAdmin);
router.use(uploadRateLimiter);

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
 * POST /api/v1/admin/media/bulk-upload
 * Bulk upload files with duplicate handling
 */
router.post(
  '/bulk-upload',
  requirePermission('media:upload'),
  (req: Request, res: Response, next: NextFunction): void => {
    // Multer middleware with error handling
    uploadMedia.array('files', 100)(req, res, (err: any) => {
      if (err) {
        logger.error('Multer error:', { code: err.code, message: err.message });
        
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            success: false,
            error: 'File too large',
            details: `One or more files exceed the maximum file size limit (${config.upload.maxFileSize})`,
            help: 'Please ensure all files are under the size limit.',
          });
          return;
        }
        
        if (err.code === 'LIMIT_FILE_COUNT') {
          res.status(400).json({
            success: false,
            error: 'Too many files',
            details: 'Maximum 100 files can be uploaded at once',
            help: 'Please upload files in smaller batches.',
          });
          return;
        }
        
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          res.status(400).json({
            success: false,
            error: 'Unexpected file field',
            details: 'Files must be uploaded using the "files" field name',
          });
          return;
        }
        
        // Other multer errors
        res.status(400).json({
          success: false,
          error: 'Upload error',
          details: err.message || 'File upload failed',
        });
        return;
      }
      next();
    });
  },
  validateUploadedFiles,
  [
    body('folderId').isUUID().withMessage('folderId is required'),
    body('duplicateAction')
      .optional()
      .isIn(['skip', 'replace', 'keep_both'])
      .withMessage('duplicateAction must be skip, replace, or keep_both'),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      const files = req.files as Express.Multer.File[];
      const { folderId, duplicateAction = 'skip' } = req.body;

      if (!files || files.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'No files uploaded',
          details: 'Please select at least one file to upload.',
        });
      }

      const result = await mediaBulkService.bulkUpload(
        files,
        folderId,
        adminId,
        duplicateAction
      );

      // Build detailed response message
      const messages: string[] = [];
      if (result.uploaded.length > 0) {
        messages.push(`${result.uploaded.length} file(s) uploaded successfully`);
      }
      if (result.skipped.length > 0) {
        messages.push(`${result.skipped.length} file(s) skipped (duplicates)`);
      }
      if (result.failed.length > 0) {
        messages.push(`${result.failed.length} file(s) failed`);
      }

      const statusCode = result.failed.length === files.length ? 400 : 
                        result.failed.length > 0 ? 207 : 201; // 207 = Multi-Status (partial success)

      res.status(statusCode).json({
        success: result.success && result.failed.length === 0,
        message: messages.length > 0 ? messages.join(', ') : 'Upload completed',
        data: {
          uploaded: result.uploaded.length,
          skipped: result.skipped.length,
          failed: result.failed.length,
          sessionId: result.sessionId,
          details: {
            uploaded: result.uploaded.map((m) => ({ id: m.id, title: m.title })),
            skipped: result.skipped.map((s) => ({
              filename: s.filename,
              reason: s.reason || 'Duplicate file',
            })),
            failed: result.failed.map((f) => ({
              filename: f.filename,
              error: f.error || 'Unknown error',
            })),
          },
        },
      });
      return;
    } catch (error: any) {
      logger.error('Error in bulk upload:', error);
      
      // Handle multer-specific errors
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          error: 'File too large',
          details: `One or more files exceed the maximum file size limit (${config.upload.maxFileSize})`,
          help: 'Please ensure all files are under the size limit.',
        });
      }
      
      if (error.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({
          success: false,
          error: 'Too many files',
          details: 'Maximum 100 files can be uploaded at once',
          help: 'Please upload files in smaller batches.',
        });
      }
      
      if (error.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({
          success: false,
          error: 'Unexpected file field',
          details: 'Files must be uploaded using the "files" field name',
        });
      }
      
      // Check if it's a multer file filter error
      if (error.message && error.message.includes('Invalid file type')) {
        return res.status(400).json({
          success: false,
          error: 'File validation failed',
          details: error.message,
          help: 'Please ensure all files are valid images (JPEG, PNG, WebP, AVIF) or videos (MP4, MOV, etc.)',
        });
      }
      
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to upload files',
        details: 'An unexpected error occurred during upload. Please check server logs for details.',
      });
      return;
    }
  }
);

/**
 * GET /api/v1/admin/media/upload-session/:sessionId
 * Get upload session status
 */
router.get(
  '/upload-session/:sessionId',
  requirePermission('media:read'),
  param('sessionId').isUUID(),
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const session = await mediaBulkService.getUploadSession(req.params.sessionId);

      if (!session) {
        return res.status(404).json({
          success: false,
          error: 'Upload session not found',
        });
      }

      res.json({
        success: true,
        data: session,
      });
      return;
    } catch (error: any) {
      logger.error('Error getting upload session:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get upload session',
      });
      return;
    }
  }
);

/**
 * GET /api/v1/admin/media/sorted
 * Get sorted media list
 */
router.get(
  '/sorted',
  requirePermission('media:read'),
  [
    query('folderId').isUUID().withMessage('folderId is required'),
    query('sortField').optional().isIn(['name', 'created_at', 'updated_at', 'file_size', 'exif_date_taken']),
    query('sortDirection').optional().isIn(['ASC', 'DESC']),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const folderId = req.query.folderId as string;
      const sortField = (req.query.sortField as string) || 'created_at';
      const sortDirection = (req.query.sortDirection as 'ASC' | 'DESC') || 'DESC';

      const media = await mediaBulkService.getMediaSorted(folderId, sortField, sortDirection);

      res.json({
        success: true,
        data: media,
      });
    } catch (error: any) {
      logger.error('Error getting sorted media:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get sorted media',
      });
    }
  }
);

/**
 * POST /api/v1/admin/media/bulk-rename
 * Bulk rename media items with pattern
 */
router.post(
  '/bulk-rename',
  requirePermission('media:update'),
  [
    body('mediaIds').isArray().withMessage('mediaIds must be an array'),
    body('mediaIds.*').isUUID(),
    body('pattern').isIn(['prefix', 'suffix', 'replace', 'sequential']).withMessage('Invalid pattern'),
    body('config').isObject().withMessage('config is required'),
    body('config.prefix').optional().isString(),
    body('config.suffix').optional().isString(),
    body('config.find').optional().isString(),
    body('config.replace').optional().isString(),
    body('config.startNumber').optional().isInt({ min: 1 }),
    body('config.padLength').optional().isInt({ min: 1, max: 10 }),
  ],
  handleValidationErrors,
  async (req: Request, res: Response) => {
    try {
      const adminId = (req as any).user!.id;
      const { mediaIds, pattern, config } = req.body;

      await mediaBulkService.bulkRename(mediaIds, pattern, config, adminId);

      res.json({
        success: true,
        message: `Renamed ${mediaIds.length} media items successfully`,
      });
    } catch (error: any) {
      logger.error('Error in bulk rename:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to rename media items',
      });
    }
  }
);

export default router;

