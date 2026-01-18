import { Router } from 'express';
import * as mediaController from '../controllers/media.controller';
import { authorizeAdmin, optionalAuth } from '../middleware/auth.middleware';
import { requireMediaAccess } from '../middleware/accessControl.middleware';
import { uploadImage, uploadVideo } from '../utils/storage';

const router = Router();

// Public routes with optional auth (to include user's like status if logged in)
// CRITICAL FIX: Use optionalAuth to pass userId to controller when available
// Access control: Media list is filtered by access in controller
router.get('/', optionalAuth, mediaController.getAllMedia);
// Access control: Check media access before returning details
router.get('/:id', optionalAuth, requireMediaAccess(), mediaController.getMediaById);
// Access control: Check media access before serving file
router.get('/:id/file', optionalAuth, requireMediaAccess(), mediaController.serveMedia);
// PHASE 1: Generate optimized thumbnail on-demand (for migration)
router.post('/:id/generate-thumbnail', authorizeAdmin, mediaController.generateOptimizedThumbnail);

// Admin-only routes
router.post(
  '/upload/image',
  authorizeAdmin,
  uploadImage.single('file'),
  mediaController.uploadImage
);

router.post(
  '/upload/video',
  authorizeAdmin,
  uploadVideo.single('file'),
  mediaController.uploadVideo
);

router.put('/:id', authorizeAdmin, mediaController.updateMedia);
router.delete('/:id', authorizeAdmin, mediaController.deleteMedia);

export default router;

