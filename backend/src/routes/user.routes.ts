import { Router } from 'express';
import * as userController from '../controllers/user.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

// All routes require authentication
router.use(authenticate);

router.get('/profile', userController.getProfile);
router.put('/profile', userController.updateProfile);
router.post(
  '/profile/picture',
  userController.uploadProfilePicture.single('file'),
  userController.uploadProfilePictureHandler
);
router.get('/stats', userController.getUserStats);

export default router;

