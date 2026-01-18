import { Request, Response, NextFunction } from 'express';
import * as accessCheckService from '../services/accessCheck.service';
import logger from '../utils/logger';

/**
 * Check if user is admin
 * Helper function to determine if the authenticated user is an admin
 * 
 * Admin users are identified by:
 * - userType === 'admin' (set by authorizeAdmin middleware)
 * 
 * CRITICAL FIX: Only check userType, not role property existence.
 * Regular users might also have a role property, which would incorrectly
 * grant admin access.
 */
function isAdminUser(req: Request): boolean {
  const user = (req as any).user;
  if (!user) {
    return false;
  }
  // CRITICAL FIX: Only check userType === 'admin' explicitly
  // authorizeAdmin middleware sets userType = 'admin' for admin users
  return user.userType === 'admin';
}

/**
 * Require folder access middleware
 * Checks if the authenticated user has access to the folder specified in route params
 * 
 * Usage:
 * router.get('/folders/:id', requireFolderAccess(), handler);
 * router.get('/folders/:folderId/media', requireFolderAccess('folderId'), handler);
 */
export const requireFolderAccess = (folderIdParam: string = 'id') => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const folderId = req.params[folderIdParam];
      
      if (!folderId) {
        res.status(400).json({
          success: false,
          error: 'Folder ID is required',
        });
        return;
      }

      // Get user ID (may be undefined for unauthenticated users)
      const userId = (req as any).user?.id;
      
      // Check if user is admin
      const isAdmin = isAdminUser(req);

      // Admin bypass - admins always have access
      if (isAdmin) {
        next();
        return;
      }

      // For unauthenticated users, deny access
      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }

      // Check folder access
      const hasAccess = await accessCheckService.checkFolderAccess(userId, folderId, isAdmin);

      if (!hasAccess) {
        res.status(403).json({
          success: false,
          error: 'Access denied to this folder',
        });
        return;
      }

      next();
    } catch (error) {
      logger.error('Error checking folder access', {
        error,
        folderId: req.params[folderIdParam],
        userId: (req as any).user?.id,
      });
      res.status(500).json({
        success: false,
        error: 'Failed to verify folder access',
      });
    }
  };
};

/**
 * Require media access middleware
 * Checks if the authenticated user has access to the media item specified in route params
 * 
 * Usage:
 * router.get('/media/:id', requireMediaAccess(), handler);
 * router.get('/media/:mediaId/file', requireMediaAccess('mediaId'), handler);
 */
export const requireMediaAccess = (mediaIdParam: string = 'id') => {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const mediaId = req.params[mediaIdParam];
      
      if (!mediaId) {
        res.status(400).json({
          success: false,
          error: 'Media ID is required',
        });
        return;
      }

      // Get user ID (may be undefined for unauthenticated users)
      const userId = (req as any).user?.id;
      
      // Check if user is admin
      const isAdmin = isAdminUser(req);

      // Admin bypass - admins always have access
      if (isAdmin) {
        next();
        return;
      }

      // For unauthenticated users, deny access
      if (!userId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
        return;
      }

      // Check media access
      const hasAccess = await accessCheckService.checkMediaAccess(userId, mediaId, isAdmin);

      if (!hasAccess) {
        res.status(403).json({
          success: false,
          error: 'Access denied to this media',
        });
        return;
      }

      next();
    } catch (error) {
      logger.error('Error checking media access', {
        error,
        mediaId: req.params[mediaIdParam],
        userId: (req as any).user?.id,
      });
      res.status(500).json({
        success: false,
        error: 'Failed to verify media access',
      });
    }
  };
};

/**
 * Optional folder access check (for filtering)
 * Does not fail if user doesn't have access, but sets req.hasFolderAccess flag
 * Useful for endpoints that return lists and need to filter results
 */
export const optionalFolderAccessCheck = (folderIdParam: string = 'id') => {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const folderId = req.params[folderIdParam];
      const userId = (req as any).user?.id;
      const isAdmin = isAdminUser(req);

      if (folderId && userId) {
        const hasAccess = await accessCheckService.checkFolderAccess(userId, folderId, isAdmin);
        (req as any).hasFolderAccess = hasAccess;
      } else {
        (req as any).hasFolderAccess = false;
      }

      next();
    } catch (error) {
      logger.error('Error in optional folder access check', { error });
      (req as any).hasFolderAccess = false;
      next(); // Continue even on error
    }
  };
};
