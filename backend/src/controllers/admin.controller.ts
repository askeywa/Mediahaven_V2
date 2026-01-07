import { Request, Response } from 'express';
import * as userModel from '../models/user.model';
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
    } = req.query;

    const pageNum = parseInt(page as string);
    const limitNum = parseInt(limit as string);

    const filters: {
      subscriptionPlan?: 'free' | 'paid';
      isActive?: boolean;
      search?: string;
    } = {};

    if (subscriptionPlan) {
      filters.subscriptionPlan = subscriptionPlan as 'free' | 'paid';
    }

    if (isActive !== undefined) {
      filters.isActive = isActive === 'true';
    }

    if (search) {
      filters.search = search as string;
    }

    const result = await userModel.getAllUsers(pageNum, limitNum, filters);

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

    const user = await userModel.findUserById(id);

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    const updated = await userModel.updateUser(id, {
      fullName,
      email,
      subscriptionPlan,
      isActive,
    });

    if (!updated) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    // Remove sensitive data
    const { passwordHash, mfaSecret, ...safeUser } = updated;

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

// Delete user (admin only)
export async function deleteUser(req: Request, res: Response): Promise<void> {
  try {
    const { id } = req.params;

    const deleted = await userModel.deleteUser(id);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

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

