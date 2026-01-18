import { Router, Request, Response, NextFunction } from 'express';
import * as userFolderController from '../controllers/user-folder.controller';
import { authenticate } from '../middleware/auth.middleware';
import { body, param, query, validationResult } from 'express-validator';

const router = Router();

// All routes require authentication
router.use(authenticate);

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

// Folder CRUD
router.post(
  '/',
  [
    body('name').trim().notEmpty().withMessage('Folder name is required')
      .isLength({ max: 255 }).withMessage('Folder name must be 255 characters or less'),
    body('parentFolderId').optional().custom((value) => {
      if (value === null || value === undefined || value === '') {
        return true;
      }
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      return uuidRegex.test(value) || Promise.reject('parentFolderId must be a valid UUID or empty');
    }),
  ],
  handleValidationErrors,
  userFolderController.createFolder
);

router.get('/', userFolderController.getUserFolders);

router.get(
  '/:id',
  [param('id').isUUID().withMessage('Folder ID must be a valid UUID')],
  handleValidationErrors,
  userFolderController.getFolderById
);

router.put(
  '/:id',
  [
    param('id').isUUID().withMessage('Folder ID must be a valid UUID'),
    body('name').optional().trim().notEmpty().withMessage('Folder name cannot be empty if provided')
      .isLength({ max: 255 }).withMessage('Folder name must be 255 characters or less'),
    body('parentFolderId').optional().custom((value) => {
      if (value === null || value === undefined || value === '') {
        return true;
      }
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      return uuidRegex.test(value) || Promise.reject('parentFolderId must be a valid UUID or empty');
    }),
  ],
  handleValidationErrors,
  userFolderController.updateFolder
);

router.delete(
  '/:id',
  [param('id').isUUID().withMessage('Folder ID must be a valid UUID')],
  handleValidationErrors,
  userFolderController.deleteFolder
);

// Folder media operations
router.get(
  '/:id/media',
  [
    param('id').isUUID().withMessage('Folder ID must be a valid UUID'),
    query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  ],
  handleValidationErrors,
  userFolderController.getFolderMedia
);

router.post(
  '/move',
  [
    body('mediaIds').isArray({ min: 1 }).withMessage('mediaIds must be a non-empty array'),
    body('mediaIds.*').isUUID().withMessage('All mediaIds must be valid UUIDs'),
    body('folderId').isUUID().withMessage('folderId must be a valid UUID'),
  ],
  handleValidationErrors,
  userFolderController.moveImagesToFolder
);

router.post(
  '/copy',
  [
    body('mediaIds').isArray({ min: 1 }).withMessage('mediaIds must be a non-empty array'),
    body('mediaIds.*').isUUID().withMessage('All mediaIds must be valid UUIDs'),
    body('folderId').isUUID().withMessage('folderId must be a valid UUID'),
  ],
  handleValidationErrors,
  userFolderController.copyImagesToFolder
);

router.post(
  '/remove',
  [
    body('mediaIds').isArray({ min: 1 }).withMessage('mediaIds must be a non-empty array'),
    body('mediaIds.*').isUUID().withMessage('All mediaIds must be valid UUIDs'),
    body('folderId').isUUID().withMessage('folderId must be a valid UUID'),
  ],
  handleValidationErrors,
  userFolderController.removeImagesFromFolder
);

export default router;

