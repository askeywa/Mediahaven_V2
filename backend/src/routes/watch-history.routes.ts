import { Router } from 'express';
import * as watchHistoryController from '../controllers/watch-history.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

// All routes require authentication
router.use(authenticate);

router.post('/:mediaId', watchHistoryController.updateWatchHistory);
router.get('/', watchHistoryController.getWatchHistory);
router.get('/:mediaId', watchHistoryController.getWatchPosition);
router.delete('/', watchHistoryController.clearWatchHistory);

export default router;

