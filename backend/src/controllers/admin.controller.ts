import { Request, Response } from 'express';
import * as userModel from '../models/user.model';
import { deleteAllUserSessions } from '../services/session.service';
import logger from '../utils/logger';

// Get all users (admin only)
export async function getAllUsers(req: Request, res: Response): Promise<void> {
  try {
    const {
      page = '1',
      limit = '20',
      search,
      subscriptionPlan,
      isActive,
      sortBy = 'created_at',
      sortOrder = 'DESC',
    } = req.query;

    // Security: Validate and sanitize pagination inputs
    const pageNum = Math.max(1, parseInt(page as string, 10)) || 1;
    const limitNum = Math.min(Math.max(1, parseInt(limit as string, 10)) || 20, 100); // Max 100 per page

    // Security: Validate sort parameters
    const sanitizedSortBy = String(sortBy);
    const sanitizedSortOrder = (sortOrder as string).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const filters: {
      subscriptionPlan?: 'free' | 'paid';
      isActive?: boolean;
      search?: string;
    } = {};

    // Security: Validate subscription plan
    if (subscriptionPlan) {
      if (subscriptionPlan !== 'free' && subscriptionPlan !== 'paid') {
        res.status(400).json({
          success: false,
          error: 'Invalid subscription plan filter',
        });
        return;
      }
      filters.subscriptionPlan = subscriptionPlan as 'free' | 'paid';
    }

    if (isActive !== undefined) {
      filters.isActive = isActive === 'true';
    }

    // Security: Validate and sanitize search input
    if (search) {
      const searchTerm = String(search).trim();
      if (searchTerm.length > 255) {
        res.status(400).json({
          success: false,
          error: 'Search term too long',
        });
        return;
      }
      filters.search = searchTerm;
    }

    const result = await userModel.getAllUsers(
      pageNum,
      limitNum,
      filters,
      sanitizedSortBy,
      sanitizedSortOrder
    );

    res.json({
      success: true,
      data: {
        users: result.users.map((user) => {
          // Remove sensitive data
          const { passwordHash, mfaSecret, ...safeUser } = user;
          return safeUser;
        }),
        pagination: {
          page: result.page,
          limit: limitNum,
          total: result.total,
          totalPages: result.totalPages,
        },
      },
    });
  } catch (error) {
    logger.error('Failed to get all users:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve users',
    });
  }
}

// Get user by ID (admin only)
export async function getUserById(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const user = await userModel.findUserById(id);

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    // Remove sensitive data
    const { passwordHash, mfaSecret, ...safeUser } = user;

    res.json({
      success: true,
      data: { user: safeUser },
    });
  } catch (error) {
    logger.error('Failed to get user by ID:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve user',
    });
  }
}

// Update user (admin only)
export async function updateUser(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;
    const { fullName, email, subscriptionPlan, isActive } = req.body;

    // Security: Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      res.status(400).json({
        success: false,
        error: 'Invalid user ID format',
      });
      return;
    }

    // Security: Validate input data
    const updateData: userModel.UpdateUserData = {};

    if (fullName !== undefined) {
      const sanitized = String(fullName).trim();
      if (sanitized.length === 0 || sanitized.length > 255) {
        res.status(400).json({
          success: false,
          error: 'Invalid full name',
        });
        return;
      }
      updateData.fullName = sanitized;
    }

    if (email !== undefined) {
      const sanitized = String(email).trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(sanitized) || sanitized.length > 255) {
        res.status(400).json({
          success: false,
          error: 'Invalid email format',
        });
        return;
      }
      updateData.email = sanitized;
    }

    if (subscriptionPlan !== undefined) {
      if (subscriptionPlan !== 'free' && subscriptionPlan !== 'paid') {
        res.status(400).json({
          success: false,
          error: 'Invalid subscription plan',
        });
        return;
      }
      updateData.subscriptionPlan = subscriptionPlan;
    }

    if (isActive !== undefined) {
      if (typeof isActive !== 'boolean') {
        res.status(400).json({
          success: false,
          error: 'isActive must be a boolean',
        });
        return;
      }
      updateData.isActive = isActive;
    }

    // Get current user state to detect changes
    const user = await userModel.findUserById(id);

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    // Track if we need to invalidate sessions
    const wasActive = user.isActive;
    const willBeActive = updateData.isActive !== undefined ? updateData.isActive : wasActive;

    const updated = await userModel.updateUser(id, updateData);

    if (!updated) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    // Security: Invalidate all sessions if user is being blocked/deactivated
    // This prevents race conditions where user might still use their session
    if (wasActive && !willBeActive) {
      try {
        await deleteAllUserSessions(id, 'user');
        logger.info('User sessions invalidated due to deactivation', {
          userId: id,
          adminId: req.user?.id,
        });
      } catch (sessionError) {
        // Log error but don't fail the request - user is still updated
        logger.error('Failed to invalidate user sessions', {
          error: sessionError,
          userId: id,
        });
      }
    }

    // Remove sensitive data
    const { passwordHash, mfaSecret, ...safeUser } = updated;

    logger.info('User updated by admin', {
      userId: id,
      adminId: req.user?.id,
      changes: Object.keys(updateData),
    });

    res.json({
      success: true,
      message: 'User updated successfully',
      data: { user: safeUser },
    });
  } catch (error) {
    logger.error('Failed to update user:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update user',
    });
  }
}

// Bulk update users (admin only)
// Security: Rate limiting should be applied at middleware level
export async function bulkUpdateUsers(req: Request, res: Response): Promise<void> {
  try {
    const { updates } = req.body;

    // Security: Validate input structure
    if (!Array.isArray(updates)) {
      res.status(400).json({
        success: false,
        error: 'Updates must be an array',
      });
      return;
    }

    // Security: Limit batch size to prevent DoS
    if (updates.length > 100) {
      res.status(400).json({
        success: false,
        error: 'Maximum 100 users can be updated at once',
      });
      return;
    }

    if (updates.length === 0) {
      res.status(400).json({
        success: false,
        error: 'No updates provided',
      });
      return;
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    
    // CRITICAL FIX: Check for duplicate user IDs
    const userIds = new Set<string>();
    const duplicateIds: string[] = [];
    for (const update of updates) {
      if (update.id && userIds.has(update.id)) {
        duplicateIds.push(update.id);
      }
      if (update.id) {
        userIds.add(update.id);
      }
    }
    
    if (duplicateIds.length > 0) {
      res.status(400).json({
        success: false,
        error: `Duplicate user IDs found: ${duplicateIds.slice(0, 5).join(', ')}${duplicateIds.length > 5 ? '...' : ''}`,
      });
      return;
    }
    
    const results: Array<{ id: string; success: boolean; error?: string }> = [];
    const sessionInvalidations: Array<{ userId: string; wasActive: boolean }> = [];

    // NOTE: Full transaction atomicity would require refactoring updateUser to accept a client parameter
    // For now, we process sequentially and track failures
    // This prevents race conditions but doesn't guarantee all-or-nothing atomicity
    for (const update of updates) {
      const { id, fullName, email, subscriptionPlan, isActive } = update;

      // Security: Validate each update
      if (!id || !uuidRegex.test(id)) {
        results.push({ id: id || 'unknown', success: false, error: 'Invalid user ID' });
        continue;
      }

      try {
        // Get current user state
        const user = await userModel.findUserById(id);
        if (!user) {
          results.push({ id, success: false, error: 'User not found' });
          continue;
        }

        const wasActive = user.isActive;
        const updateData: userModel.UpdateUserData = {};

        // Security: Validate and sanitize each field
        if (fullName !== undefined) {
          const sanitized = String(fullName).trim();
          if (sanitized.length === 0 || sanitized.length > 255) {
            results.push({ id, success: false, error: 'Invalid full name' });
            continue;
          }
          updateData.fullName = sanitized;
        }

        if (email !== undefined) {
          const sanitized = String(email).trim().toLowerCase();
          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRegex.test(sanitized) || sanitized.length > 255) {
            results.push({ id, success: false, error: 'Invalid email format' });
            continue;
          }
          updateData.email = sanitized;
        }

        if (subscriptionPlan !== undefined) {
          if (subscriptionPlan !== 'free' && subscriptionPlan !== 'paid') {
            results.push({ id, success: false, error: 'Invalid subscription plan' });
            continue;
          }
          updateData.subscriptionPlan = subscriptionPlan;
        }

        if (isActive !== undefined) {
          if (typeof isActive !== 'boolean') {
            results.push({ id, success: false, error: 'isActive must be a boolean' });
            continue;
          }
          updateData.isActive = isActive;
        }

        const updated = await userModel.updateUser(id, updateData);
        if (!updated) {
          results.push({ id, success: false, error: 'Update failed' });
          continue;
        }

        // Track users whose sessions need invalidation
        const willBeActive = updateData.isActive !== undefined ? updateData.isActive : wasActive;
        if (wasActive && !willBeActive) {
          sessionInvalidations.push({ userId: id, wasActive });
        }

        results.push({ id, success: true });
      } catch (error) {
        logger.error('Failed to update user in bulk operation', { userId: id, error });
        results.push({ id, success: false, error: 'Internal error' });
      }
    }

    // Invalidate sessions for deactivated users (non-blocking)
    // Process in parallel but don't fail the request if it fails
    const invalidationPromises = sessionInvalidations.map(async ({ userId }) => {
      try {
        await deleteAllUserSessions(userId, 'user');
        logger.info('User sessions invalidated in bulk update', {
          userId,
          adminId: req.user?.id,
        });
      } catch (error) {
        logger.error('Failed to invalidate sessions in bulk update', {
          userId,
          error,
        });
      }
    });

    // Don't await - let it run in background
    Promise.all(invalidationPromises).catch(() => {
      // Already logged above
    });

    const successCount = results.filter(r => r.success).length;
    const failureCount = results.length - successCount;

    logger.info('Bulk user update completed', {
      total: results.length,
      success: successCount,
      failed: failureCount,
      adminId: req.user?.id,
    });

    res.json({
      success: true,
      message: `Updated ${successCount} user(s), ${failureCount} failed`,
      data: {
        results,
        summary: {
          total: results.length,
          success: successCount,
          failed: failureCount,
        },
      },
    });
  } catch (error) {
    logger.error('Failed to bulk update users:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to bulk update users',
    });
  }
}

// Delete user (admin only)
export async function deleteUser(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    // Security: Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      res.status(400).json({
        success: false,
        error: 'Invalid user ID format',
      });
      return;
    }

    const deleted = await userModel.deleteUser(id);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    // Invalidate sessions for deleted user
    try {
      await deleteAllUserSessions(id, 'user');
      logger.info('User sessions invalidated due to deletion', {
        userId: id,
        adminId: req.user?.id,
      });
    } catch (sessionError) {
      // Log but don't fail - user is already deleted
      logger.error('Failed to invalidate sessions for deleted user', {
        error: sessionError,
        userId: id,
      });
    }

    logger.info('User deleted by admin', {
      userId: id,
      adminId: req.user?.id,
    });

    res.json({
      success: true,
      message: 'User deleted successfully',
    });
  } catch (error) {
    logger.error('Failed to delete user:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete user',
    });
  }
}

