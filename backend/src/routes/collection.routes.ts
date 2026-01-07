import { Router } from 'express';
import * as collectionController from '../controllers/collection.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

// All routes require authentication
router.use(authenticate);

router.post('/', collectionController.createCollection);
router.get('/', collectionController.getUserCollections);
router.get('/:id', collectionController.getCollectionById);
router.put('/:id', collectionController.updateCollection);
router.delete('/:id', collectionController.deleteCollection);
router.post('/:id/items', collectionController.addItemToCollection);
router.delete('/:id/items/:mediaId', collectionController.removeItemFromCollection);
router.get('/:id/items', collectionController.getCollectionItems);

export default router;

