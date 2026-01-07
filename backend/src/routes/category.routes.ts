import { Router } from 'express';
import * as categoryController from '../controllers/category.controller';
import { authorizeAdmin } from '../middleware/auth.middleware';

const router = Router();

// Public routes
router.get('/', categoryController.getAllCategories);
router.get('/:id', categoryController.getCategoryById);

// Admin-only routes
router.post('/', authorizeAdmin, categoryController.createCategory);
router.put('/:id', authorizeAdmin, categoryController.updateCategory);
router.delete('/:id', authorizeAdmin, categoryController.deleteCategory);

export default router;

