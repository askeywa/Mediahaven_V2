import { Request, Response } from 'express';
import * as userGroupModel from '../models/userGroup.model';
import * as userModel from '../models/user.model';
import { validationResult } from 'express-validator';
import logger from '../utils/logger';

/**
 * Validation error handler
 */
const handleValidationErrors = (req: Request, res: Response, next: any): void => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array(),
    });
    return;
  }
  next();
};

/**
 * GET /api/v1/admin/groups
 * Get all user groups
 */
export async function getAllGroups(_req: Request, res: Response): Promise<void> {
  try {
    const groups = await userGroupModel.getAllUserGroups();

    res.json({
      success: true,
      data: {
        groups,
      },
    });
  } catch (error: any) {
    logger.error('Error getting all groups:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve groups',
    });
  }
}

/**
 * GET /api/v1/admin/groups/:id
 * Get group by ID
 */
export async function getGroupById(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const group = await userGroupModel.getUserGroupById(id);

    if (!group) {
      res.status(404).json({
        success: false,
        error: 'Group not found',
      });
      return;
    }

    // Get group members with user details
    const memberIds = await userGroupModel.getGroupMembers(id);
    const members = await Promise.all(
      memberIds.map(async (userId) => {
        const user = await userModel.findUserById(userId);
        return user
          ? {
              id: user.id,
              email: user.email,
              fullName: user.fullName,
              subscriptionPlan: user.subscriptionPlan,
              isActive: user.isActive,
            }
          : null;
      })
    );

    res.json({
      success: true,
      data: {
        ...group,
        members: members.filter((m) => m !== null),
      },
    });
  } catch (error: any) {
    logger.error('Error getting group by ID:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve group',
    });
  }
}

/**
 * POST /api/v1/admin/groups
 * Create new user group
 */
export async function createGroup(req: Request, res: Response): Promise<void> {
  try {
    const adminId = (req as any).user!.id;
    const { name, description } = req.body;

    // Check if group with same name already exists
    const existingGroup = await userGroupModel.getUserGroupByName(name);
    if (existingGroup) {
      res.status(409).json({
        success: false,
        error: 'Group with this name already exists',
      });
      return;
    }

    const group = await userGroupModel.createUserGroup(
      { name, description },
      adminId
    );

    res.status(201).json({
      success: true,
      message: 'Group created successfully',
      data: group,
    });
  } catch (error: any) {
    logger.error('Error creating group:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to create group',
    });
  }
}

/**
 * PUT /api/v1/admin/groups/:id
 * Update group
 */
export async function updateGroup(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { name, description } = req.body;

    // Check if group exists
    const existingGroup = await userGroupModel.getUserGroupById(id);
    if (!existingGroup) {
      res.status(404).json({
        success: false,
        error: 'Group not found',
      });
      return;
    }

    // If name is being changed, check for duplicates
    if (name && name !== existingGroup.name) {
      const duplicateGroup = await userGroupModel.getUserGroupByName(name);
      if (duplicateGroup) {
        res.status(409).json({
          success: false,
          error: 'Group with this name already exists',
        });
        return;
      }
    }

    const updatedGroup = await userGroupModel.updateUserGroup(id, {
      name,
      description,
    });

    if (!updatedGroup) {
      res.status(404).json({
        success: false,
        error: 'Group not found',
      });
      return;
    }

    res.json({
      success: true,
      message: 'Group updated successfully',
      data: updatedGroup,
    });
  } catch (error: any) {
    logger.error('Error updating group:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update group',
    });
  }
}

/**
 * DELETE /api/v1/admin/groups/:id
 * Delete group
 */
export async function deleteGroup(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    // Check if group exists
    const group = await userGroupModel.getUserGroupById(id);
    if (!group) {
      res.status(404).json({
        success: false,
        error: 'Group not found',
      });
      return;
    }

    // Get member count for warning
    const memberCount = group.memberCount || 0;

    const deleted = await userGroupModel.deleteUserGroup(id);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Group not found',
      });
      return;
    }

    logger.info('Group deleted', {
      groupId: id,
      groupName: group.name,
      memberCount,
    });

    res.json({
      success: true,
      message: `Group "${group.name}" deleted successfully${memberCount > 0 ? ` (${memberCount} members removed)` : ''}`,
    });
  } catch (error: any) {
    logger.error('Error deleting group:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to delete group',
    });
  }
}

/**
 * POST /api/v1/admin/groups/:id/members
 * Add users to group
 */
export async function addGroupMembers(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { userIds } = req.body;
    const adminId = (req as any).user!.id;

    if (!Array.isArray(userIds) || userIds.length === 0) {
      res.status(400).json({
        success: false,
        error: 'userIds must be a non-empty array',
      });
      return;
    }

    // Validate all userIds are UUIDs
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const invalidIds = userIds.filter((id: string) => !uuidRegex.test(id));
    if (invalidIds.length > 0) {
      res.status(400).json({
        success: false,
        error: `Invalid user IDs: ${invalidIds.slice(0, 5).join(', ')}${invalidIds.length > 5 ? '...' : ''}`,
      });
      return;
    }

    // Check if group exists
    const group = await userGroupModel.getUserGroupById(id);
    if (!group) {
      res.status(404).json({
        success: false,
        error: 'Group not found',
      });
      return;
    }

    const addedCount = await userGroupModel.addUsersToGroup(id, userIds, adminId);

    res.json({
      success: true,
      message: `${addedCount} user(s) added to group`,
      data: {
        addedCount,
        requestedCount: userIds.length,
      },
    });
  } catch (error: any) {
    logger.error('Error adding group members:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to add users to group',
    });
  }
}

/**
 * DELETE /api/v1/admin/groups/:id/members/:userId
 * Remove user from group
 */
export async function removeGroupMember(req: Request, res: Response): Promise<void> {
  try {
    const { id, userId } = req.params;

    // Check if group exists
    const group = await userGroupModel.getUserGroupById(id);
    if (!group) {
      res.status(404).json({
        success: false,
        error: 'Group not found',
      });
      return;
    }

    const removedCount = await userGroupModel.removeUsersFromGroup(id, [userId]);

    if (removedCount === 0) {
      res.status(404).json({
        success: false,
        error: 'User is not a member of this group',
      });
      return;
    }

    res.json({
      success: true,
      message: 'User removed from group',
    });
  } catch (error: any) {
    logger.error('Error removing group member:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to remove user from group',
    });
  }
}

/**
 * GET /api/v1/admin/groups/:id/members
 * Get all members of a group
 */
export async function getGroupMembers(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    // Check if group exists
    const group = await userGroupModel.getUserGroupById(id);
    if (!group) {
      res.status(404).json({
        success: false,
        error: 'Group not found',
      });
      return;
    }

    // Get group members with user details
    const memberIds = await userGroupModel.getGroupMembers(id);
    const members = await Promise.all(
      memberIds.map(async (userId) => {
        const user = await userModel.findUserById(userId);
        return user
          ? {
              id: user.id,
              email: user.email,
              fullName: user.fullName,
              subscriptionPlan: user.subscriptionPlan,
              isActive: user.isActive,
            }
          : null;
      })
    );

    res.json({
      success: true,
      data: {
        members: members.filter((m) => m !== null),
      },
    });
  } catch (error: any) {
    logger.error('Error getting group members:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve group members',
    });
  }
}

export { handleValidationErrors };
