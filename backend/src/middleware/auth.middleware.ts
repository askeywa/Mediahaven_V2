import { Request, Response, NextFunction } from 'express';
import { verifyToken, hashToken } from '../services/token.service';
import { getSession, updateSessionActivity } from '../services/session.service';
import { findUserById } from '../models/user.model';
import { findAdminById } from '../models/admin.model';
import logger from '../utils/logger';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        userType: 'user' | 'admin';
        role?: string;
      };
      tokenHash?: string;
    }
  }
}

/**
 * Authenticate JWT token
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Get token from header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: 'No token provided',
      });
      return;
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Verify token
    const decoded = verifyToken(token);

    if (!decoded) {
      res.status(401).json({
        success: false,
        error: 'Invalid or expired token',
      });
      return;
    }

    // Check session validity
    const tokenHash = hashToken(token);
    const session = await getSession(tokenHash);

    if (!session) {
      res.status(401).json({
        success: false,
        error: 'Session expired or invalid',
      });
      return;
    }

    // Verify user/admin still exists and is active
    if (decoded.userType === 'user') {
      const user = await findUserById(decoded.id);
      if (!user || !user.isActive) {
        res.status(401).json({
          success: false,
          error: 'User account is inactive or deleted',
        });
        return;
      }
    } else {
      const admin = await findAdminById(decoded.id);
      if (!admin || !admin.isActive) {
        res.status(401).json({
          success: false,
          error: 'Admin account is inactive or deleted',
        });
        return;
      }
      // Update role from database (in case it changed)
      decoded.role = admin.role;
    }

    // Update session activity (asynchronously)
    updateSessionActivity(tokenHash).catch(err =>
      logger.error('Failed to update session activity', { error: err })
    );

    // Attach user info to request
    req.user = {
      id: decoded.id,
      email: decoded.email,
      userType: decoded.userType,
      role: decoded.role,
    };
    req.tokenHash = tokenHash;

    next();
  } catch (error) {
    logger.error('Authentication error', { error });
    res.status(500).json({
      success: false,
      error: 'Authentication failed',
    });
  }
};

/**
 * Require user role (for regular users only)
 */
export const requireUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'Authentication required',
    });
    return;
  }

  if (req.user.userType !== 'user') {
    res.status(403).json({
      success: false,
      error: 'Access denied. User account required.',
    });
    return;
  }

  next();
};

/**
 * Require admin role
 */
export const requireAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'Authentication required',
    });
    return;
  }

  if (req.user.userType !== 'admin') {
    res.status(403).json({
      success: false,
      error: 'Access denied. Admin privileges required.',
    });
    return;
  }

  next();
};

/**
 * Require super admin role
 */
export const requireSuperAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'Authentication required',
    });
    return;
  }

  if (req.user.userType !== 'admin' || req.user.role !== 'super_admin') {
    res.status(403).json({
      success: false,
      error: 'Access denied. Super admin privileges required.',
    });
    return;
  }

  next();
};

/**
 * Optional authentication (doesn't fail if no token)
 */
export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      // No token provided, continue without authentication
      next();
      return;
    }

    const token = authHeader.substring(7);
    const decoded = verifyToken(token);

    if (decoded) {
      const tokenHash = hashToken(token);
      const session = await getSession(tokenHash);

      if (session) {
        req.user = {
          id: decoded.id,
          email: decoded.email,
          userType: decoded.userType,
          role: decoded.role,
        };
        req.tokenHash = tokenHash;
      }
    }

    next();
  } catch (error) {
    // Silently fail for optional auth
    next();
  }
};

/**
 * Combined middleware: authenticate and require admin
 */
export const authorizeAdmin = [authenticate, requireAdmin];

