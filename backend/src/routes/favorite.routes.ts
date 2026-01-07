import { Router } from 'express';
import * as favoriteController from '../controllers/favorite.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

// All routes require authentication
router.use(authenticate);

router.post('/', favoriteController.addFavorite);
router.delete('/:mediaId', favoriteController.removeFavorite);
router.get('/', favoriteController.getUserFavorites);
router.get('/check/:mediaId', favoriteController.checkFavorite);

export default router;

