import { Router } from 'express';
import * as adminController from '../controllers/admin.controller';
import { authorizeAdmin } from '../middleware/auth.middleware';

const router = Router();

// All routes require admin authentication
router.use(authorizeAdmin);

router.get('/users', adminController.getAllUsers);
router.get('/users/:id', adminController.getUserById);
router.put('/users/:id', adminController.updateUser);
router.delete('/users/:id', adminController.deleteUser);

export default router;

