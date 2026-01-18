import { Router } from 'express';
import * as adminController from '../controllers/admin.controller';
import * as groupController from '../controllers/group.controller';
import { authorizeAdmin } from '../middleware/auth.middleware';
import { body, param } from 'express-validator';

const router = Router();

// All routes require admin authentication
router.use(authorizeAdmin);

// User management routes
router.get('/users', adminController.getAllUsers);
router.get('/users/:id', adminController.getUserById);
router.put('/users/:id', adminController.updateUser);
router.post('/users/bulk-update', adminController.bulkUpdateUsers);
router.delete('/users/:id', adminController.deleteUser);

// Group management routes
router.get(
  '/groups',
  groupController.getAllGroups
);

router.get(
  '/groups/:id',
  [param('id').isUUID().withMessage('Group ID must be a valid UUID')],
  groupController.handleValidationErrors,
  groupController.getGroupById
);

router.post(
  '/groups',
  [
    body('name').trim().notEmpty().withMessage('Group name is required').isLength({ max: 255 }).withMessage('Group name must be 255 characters or less'),
    body('description').optional().isString().isLength({ max: 1000 }).withMessage('Description must be 1000 characters or less'),
  ],
  groupController.handleValidationErrors,
  groupController.createGroup
);

router.put(
  '/groups/:id',
  [
    param('id').isUUID().withMessage('Group ID must be a valid UUID'),
    body('name').optional().trim().notEmpty().withMessage('Group name cannot be empty').isLength({ max: 255 }).withMessage('Group name must be 255 characters or less'),
    body('description').optional().isString().isLength({ max: 1000 }).withMessage('Description must be 1000 characters or less'),
  ],
  groupController.handleValidationErrors,
  groupController.updateGroup
);

router.delete(
  '/groups/:id',
  [param('id').isUUID().withMessage('Group ID must be a valid UUID')],
  groupController.handleValidationErrors,
  groupController.deleteGroup
);

router.get(
  '/groups/:id/members',
  [param('id').isUUID().withMessage('Group ID must be a valid UUID')],
  groupController.handleValidationErrors,
  groupController.getGroupMembers
);

router.post(
  '/groups/:id/members',
  [
    param('id').isUUID().withMessage('Group ID must be a valid UUID'),
    body('userIds').isArray({ min: 1 }).withMessage('userIds must be a non-empty array'),
    body('userIds.*').isUUID().withMessage('All user IDs must be valid UUIDs'),
  ],
  groupController.handleValidationErrors,
  groupController.addGroupMembers
);

router.delete(
  '/groups/:id/members/:userId',
  [
    param('id').isUUID().withMessage('Group ID must be a valid UUID'),
    param('userId').isUUID().withMessage('User ID must be a valid UUID'),
  ],
  groupController.handleValidationErrors,
  groupController.removeGroupMember
);

export default router;

