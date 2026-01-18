import { Request, Response } from 'express';
import * as folderAccessModel from '../models/folderAccess.model';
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
 * GET /api/v1/admin/folders/:id/access
 * Get folder access permissions
 */
export async function getFolderAccess(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    // Get allowed users, groups, and tiers
    const allowedTargets = await folderAccessModel.getFolderAllowedTargets(id);
    const blockedTargets = await folderAccessModel.getFolderBlockedTargets(id);

    // Fetch user details for allowed users
    const allowedUsers = await Promise.all(
      allowedTargets
        .filter((t) => t.type === 'user')
        .map(async (t) => {
          const user = await userModel.findUserById(t.id);
          return user
            ? {
                id: user.id,
                email: user.email,
                fullName: user.fullName,
              }
            : null;
        })
    );

    // Fetch group details for allowed groups
    const allowedGroups = await Promise.all(
      allowedTargets
        .filter((t) => t.type === 'group')
        .map(async (t) => {
          const group = await userGroupModel.getUserGroupById(t.id);
          return group
            ? {
                id: group.id,
                name: group.name,
              }
            : null;
        })
    );

    // Extract tier permissions (free/premium)
    const allowedTiers = allowedTargets
      .filter((t) => t.type === 'tier')
      .map((t) => t.id); // 'free' or 'premium'

    // Fetch user details for blocked users
    const blockedUsers = await Promise.all(
      blockedTargets
        .filter((t) => t.type === 'user')
        .map(async (t) => {
          const user = await userModel.findUserById(t.id);
          return user
            ? {
                id: user.id,
                email: user.email,
                fullName: user.fullName,
              }
            : null;
        })
    );

    // Fetch group details for blocked groups
    const blockedGroups = await Promise.all(
      blockedTargets
        .filter((t) => t.type === 'group')
        .map(async (t) => {
          const group = await userGroupModel.getUserGroupById(t.id);
          return group
            ? {
                id: group.id,
                name: group.name,
              }
            : null;
        })
    );

    // Extract blocked tier permissions
    const blockedTiers = blockedTargets
      .filter((t) => t.type === 'tier')
      .map((t) => t.id); // 'free' or 'premium'

    res.json({
      success: true,
      data: {
        allowedUsers: allowedUsers.filter((u) => u !== null),
        allowedGroups: allowedGroups.filter((g) => g !== null),
        allowedTiers: allowedTiers,
        blockedUsers: blockedUsers.filter((u) => u !== null),
        blockedGroups: blockedGroups.filter((g) => g !== null),
        blockedTiers: blockedTiers,
      },
    });
  } catch (error: any) {
    logger.error('Error getting folder access:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve folder access permissions',
    });
  }
}

/**
 * PUT /api/v1/admin/folders/:id/access
 * Update folder access permissions
 */
export async function updateFolderAccess(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { 
      allowedUserIds, 
      allowedGroupIds, 
      allowedTiers, 
      blockedUserIds, 
      blockedGroupIds, 
      blockedTiers 
    } = req.body;
    const adminId = (req as any).user!.id;

    // Validate inputs
    if (!Array.isArray(allowedUserIds)) {
      res.status(400).json({
        success: false,
        error: 'allowedUserIds must be an array',
      });
      return;
    }

    if (!Array.isArray(allowedGroupIds)) {
      res.status(400).json({
        success: false,
        error: 'allowedGroupIds must be an array',
      });
      return;
    }

    if (!Array.isArray(allowedTiers)) {
      res.status(400).json({
        success: false,
        error: 'allowedTiers must be an array',
      });
      return;
    }

    if (!Array.isArray(blockedUserIds)) {
      res.status(400).json({
        success: false,
        error: 'blockedUserIds must be an array',
      });
      return;
    }

    if (!Array.isArray(blockedGroupIds)) {
      res.status(400).json({
        success: false,
        error: 'blockedGroupIds must be an array',
      });
      return;
    }

    if (!Array.isArray(blockedTiers)) {
      res.status(400).json({
        success: false,
        error: 'blockedTiers must be an array',
      });
      return;
    }

    // Validate tier values
    const validTiers = ['free', 'premium'];
    const invalidAllowedTiers = allowedTiers.filter((t: string) => !validTiers.includes(t));
    const invalidBlockedTiers = blockedTiers.filter((t: string) => !validTiers.includes(t));
    
    if (invalidAllowedTiers.length > 0 || invalidBlockedTiers.length > 0) {
      res.status(400).json({
        success: false,
        error: 'Invalid tier values. Must be "free" or "premium"',
        details: {
          invalidAllowedTiers,
          invalidBlockedTiers,
        },
      });
      return;
    }

    // HIGH PRIORITY FIX: Validate all user/group IDs exist before creating permissions
    // This prevents orphaned permission records
    const invalidUserIds: string[] = [];
    const invalidGroupIds: string[] = [];

    // Validate user IDs
    for (const userId of [...allowedUserIds, ...blockedUserIds]) {
      const user = await userModel.findUserById(userId);
      if (!user) {
        invalidUserIds.push(userId);
      }
    }

    // Validate group IDs
    for (const groupId of [...allowedGroupIds, ...blockedGroupIds]) {
      const group = await userGroupModel.getUserGroupById(groupId);
      if (!group) {
        invalidGroupIds.push(groupId);
      }
    }

    if (invalidUserIds.length > 0 || invalidGroupIds.length > 0) {
      res.status(400).json({
        success: false,
        error: 'Invalid user or group IDs',
        details: {
          invalidUserIds: invalidUserIds.length > 0 ? invalidUserIds.slice(0, 10) : [],
          invalidGroupIds: invalidGroupIds.length > 0 ? invalidGroupIds.slice(0, 10) : [],
        },
      });
      return;
    }

    // Build permissions array
    const permissions: Array<{
      folderId: string;
      accessType: 'allow' | 'block';
      targetType: 'user' | 'group' | 'tier';
      targetId: string;
    }> = [];

    // Add allowed users
    allowedUserIds.forEach((userId: string) => {
      permissions.push({
        folderId: id,
        accessType: 'allow',
        targetType: 'user',
        targetId: userId,
      });
    });

    // Add allowed groups
    allowedGroupIds.forEach((groupId: string) => {
      permissions.push({
        folderId: id,
        accessType: 'allow',
        targetType: 'group',
        targetId: groupId,
      });
    });

    // Add allowed tiers
    allowedTiers.forEach((tier: string) => {
      permissions.push({
        folderId: id,
        accessType: 'allow',
        targetType: 'tier',
        targetId: tier, // 'free' or 'premium'
      });
    });

    // Add blocked users
    blockedUserIds.forEach((userId: string) => {
      permissions.push({
        folderId: id,
        accessType: 'block',
        targetType: 'user',
        targetId: userId,
      });
    });

    // Add blocked groups
    blockedGroupIds.forEach((groupId: string) => {
      permissions.push({
        folderId: id,
        accessType: 'block',
        targetType: 'group',
        targetId: groupId,
      });
    });

    // Add blocked tiers
    blockedTiers.forEach((tier: string) => {
      permissions.push({
        folderId: id,
        accessType: 'block',
        targetType: 'tier',
        targetId: tier, // 'free' or 'premium'
      });
    });

    // Update permissions (atomic operation)
    await folderAccessModel.updateFolderPermissions(id, permissions, adminId);

    logger.info('Folder access permissions updated', {
      folderId: id,
      allowedUsers: allowedUserIds.length,
      allowedGroups: allowedGroupIds.length,
      allowedTiers: allowedTiers.length,
      blockedUsers: blockedUserIds.length,
      blockedGroups: blockedGroupIds.length,
      blockedTiers: blockedTiers.length,
      adminId,
    });

    res.json({
      success: true,
      message: 'Folder access permissions updated successfully',
    });
  } catch (error: any) {
    logger.error('Error updating folder access:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to update folder access permissions',
    });
  }
}

export { handleValidationErrors };
