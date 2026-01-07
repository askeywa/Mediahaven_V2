import { Router } from 'express';
import * as mediaController from '../controllers/media.controller';
import { authorizeAdmin, optionalAuth } from '../middleware/auth.middleware';
import { uploadImage, uploadVideo } from '../utils/storage';

const router = Router();

// Public routes with optional auth (to include user's like status if logged in)
// CRITICAL FIX: Use optionalAuth to pass userId to controller when available
router.get('/', optionalAuth, mediaController.getAllMedia);
router.get('/:id', optionalAuth, mediaController.getMediaById);
router.get('/:id/file', mediaController.serveMedia);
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

