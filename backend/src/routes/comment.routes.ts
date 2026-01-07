import { Router } from 'express';
import * as commentController from '../controllers/comment.controller';
import { authenticate, optionalAuth } from '../middleware/auth.middleware';

const router = Router();

// Get comments (public, but optional auth for user's own comments)
router.get('/:mediaId', optionalAuth, commentController.getComments);

// Authenticated routes
router.use(authenticate);

router.post('/:mediaId', commentController.createComment);
router.put('/:id', commentController.updateComment);
router.delete('/:id', commentController.deleteComment);

export default router;

