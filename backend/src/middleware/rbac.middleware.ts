import { Request, Response, NextFunction } from 'express';
import logger from '../utils/logger';

/**
 * Admin Role Types
 */
export enum AdminRole {
  SUPER_ADMIN = 'super_admin',
  CONTENT_MANAGER = 'content_manager',
  VIEWER = 'viewer',
  ADMIN = 'admin', // Legacy support
}

/**
 * Permission definitions
 */
export const ROLE_PERMISSIONS: Record<AdminRole, string[]> = {
  [AdminRole.SUPER_ADMIN]: [
    'folder:create',
    'folder:read',
    'folder:update',
    'folder:delete',
    'folder:archive',
    'media:upload',
    'media:read',
    'media:update',
    'media:delete',
    'permissions:manage',
    'admin:manage',
    'analytics:view',
    'share:create',
    'audit:view',
  ],
  [AdminRole.CONTENT_MANAGER]: [
    'folder:create',
    'folder:read',
    'folder:update',
    'folder:archive',
    'media:upload',
    'media:read',
    'media:update',
    'media:delete',
    'analytics:view',
    'share:create',
  ],
  [AdminRole.VIEWER]: [
    'folder:read',
    'media:read',
    'analytics:view',
  ],
  [AdminRole.ADMIN]: [
    // Legacy admin role - same as content_manager
    'folder:create',
    'folder:read',
    'folder:update',
    'folder:archive',
    'media:upload',
    'media:read',
    'media:update',
    'media:delete',
    'analytics:view',
    'share:create',
  ],
};

/**
 * Extended Request interface with admin info
 */
export interface AuthRequest extends Request {
  admin?: {
    id: string;
    email: string;
    role: AdminRole;
    permissions: string[];
  };
}

/**
 * Get permissions for a role
 */
export function getPermissionsForRole(role: string): string[] {
  const adminRole = role as AdminRole;
  return ROLE_PERMISSIONS[adminRole] || ROLE_PERMISSIONS[AdminRole.VIEWER];
}

/**
 * Require specific permission
 */
export function requirePermission(permission: string) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || req.user.userType !== 'admin') {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    // Get admin role from request
    const role = (req.user.role || 'viewer') as AdminRole;
    const permissions = getPermissionsForRole(role);

    if (!permissions.includes(permission)) {
      logger.warn('Permission denied', {
        adminId: req.user.id,
        requiredPermission: permission,
        userRole: role,
      });

      res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
        required: permission,
        role: role,
      });
      return;
    }

    // Attach admin info to request
    req.admin = {
      id: req.user.id,
      email: req.user.email,
      role: role,
      permissions: permissions,
    };

    next();
  };
}

/**
 * Require any of the specified permissions
 */
export function requireAnyPermission(...permissions: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || req.user.userType !== 'admin') {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const role = (req.user.role || 'viewer') as AdminRole;
    const userPermissions = getPermissionsForRole(role);

    const hasPermission = permissions.some(perm => userPermissions.includes(perm));

    if (!hasPermission) {
      res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
        required: permissions,
        role: role,
      });
      return;
    }

    req.admin = {
      id: req.user.id,
      email: req.user.email,
      role: role,
      permissions: userPermissions,
    };

    next();
  };
}

/**
 * Require all of the specified permissions
 */
export function requireAllPermissions(...permissions: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || req.user.userType !== 'admin') {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const role = (req.user.role || 'viewer') as AdminRole;
    const userPermissions = getPermissionsForRole(role);

    const hasAllPermissions = permissions.every(perm => userPermissions.includes(perm));

    if (!hasAllPermissions) {
      res.status(403).json({
        success: false,
        error: 'Insufficient permissions',
        required: permissions,
        role: role,
      });
      return;
    }

    req.admin = {
      id: req.user.id,
      email: req.user.email,
      role: role,
      permissions: userPermissions,
    };

    next();
  };
}

