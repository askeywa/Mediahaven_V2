import { Router } from 'express';
import * as tagController from '../controllers/tag.controller';
import { authorizeAdmin } from '../middleware/auth.middleware';

const router = Router();

// Public routes
router.get('/', tagController.getAllTags);
router.get('/:id', tagController.getTagById);

// Admin-only routes
router.post('/', authorizeAdmin, tagController.createTag);
router.put('/:id', authorizeAdmin, tagController.updateTag);
router.delete('/:id', authorizeAdmin, tagController.deleteTag);

export default router;

