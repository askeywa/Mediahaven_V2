import { Router } from 'express';
import * as reactionController from '../controllers/reaction.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

// Authenticated routes FIRST (specific routes before param routes)
// CRITICAL: /liked-media MUST be before /:mediaId to avoid route collision
router.get('/liked-media', authenticate, reactionController.getLikedMedia);

// Public route (no auth required)
router.get('/:mediaId', reactionController.getMediaReactions);

// Other authenticated routes
router.use(authenticate);

router.post('/:mediaId/like', reactionController.likeMedia);
router.post('/:mediaId/dislike', reactionController.dislikeMedia);
router.get('/:mediaId/user', reactionController.getUserReaction);

export default router;

