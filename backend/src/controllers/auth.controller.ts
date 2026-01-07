import { Request, Response } from 'express';
import { createUser, findUserByEmail, findUserById, updateUser, updateUserLastLogin } from '../models/user.model';
import { findAdminByEmail, findAdminById, updateAdmin, updateAdminLastLogin } from '../models/admin.model';
import { comparePassword, hashPassword } from '../utils/password';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyToken,
  hashToken,
  generateSecureToken,
  parseExpiryToSeconds,
} from '../services/token.service';
import { createSession, deleteSession, deleteAllUserSessions } from '../services/session.service';
import { generateMFASecret, generateQRCode, verifyTOTP } from '../services/mfa.service';
import { sendPasswordResetEmail, sendWelcomeEmail } from '../services/email.service';
import config from '../config/environment';
import pool from '../config/database';
import logger from '../utils/logger';

/**
 * User Registration
 * POST /api/v1/auth/register
 */
export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, fullName } = req.body;

    // Check if user already exists
    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      res.status(400).json({
        success: false,
        error: 'Email already registered',
      });
      return;
    }

    // Create user
    const user = await createUser({ email, password, fullName });

    // Send welcome email (async, don't wait)
    sendWelcomeEmail(user.email, user.fullName).catch(err =>
      logger.error('Failed to send welcome email', { error: err })
    );

    // Generate tokens
    const accessToken = generateAccessToken({
      id: user.id,
      email: user.email,
      userType: 'user',
    });

    const refreshToken = generateRefreshToken({
      id: user.id,
      email: user.email,
      userType: 'user',
    });

    // Create session
    const accessTokenHash = hashToken(accessToken);
    const refreshTokenHash = hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + parseExpiryToSeconds(config.jwt.accessExpiry) * 1000);

    await createSession({
      userId: user.id,
      userType: 'user',
      tokenHash: accessTokenHash,
      refreshTokenHash,
      deviceInfo: {
        userAgent: req.headers['user-agent'],
        ip: req.ip,
      },
      expiresAt,
    });

    logger.info('User registered successfully', { userId: user.id, email: user.email });

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      data: {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          subscriptionPlan: user.subscriptionPlan,
          mfaEnabled: user.mfaEnabled,
        },
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    logger.error('Registration error', { error });
    res.status(500).json({
      success: false,
      error: 'Registration failed',
    });
  }
};

/**
 * User Login
 * POST /api/v1/auth/login
 */
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    // Find user
    const user = await findUserByEmail(email);
    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Invalid email or password',
      });
      return;
    }

    // Check if user is active
    if (!user.isActive) {
      res.status(403).json({
        success: false,
        error: 'Account is deactivated. Please contact support.',
      });
      return;
    }

    // Verify password
    const isValidPassword = await comparePassword(password, user.passwordHash);
    if (!isValidPassword) {
      res.status(401).json({
        success: false,
        error: 'Invalid email or password',
      });
      return;
    }

    // If MFA is enabled, require MFA verification
    if (user.mfaEnabled) {
      // Generate temporary token for MFA verification
      const mfaToken = generateSecureToken(32);
      const mfaTokenHash = hashToken(mfaToken);

      // Store MFA token in Redis (5 minutes expiry)
      const { redisUtils } = await import('../config/redis');
      await redisUtils.setWithExpiry(`mfa:${mfaTokenHash}`, user.id, 300);

      res.status(200).json({
        success: true,
        message: 'MFA verification required',
        data: {
          mfaRequired: true,
          mfaToken,
        },
      });
      return;
    }

    // Generate tokens
    const accessToken = generateAccessToken({
      id: user.id,
      email: user.email,
      userType: 'user',
    });

    const refreshToken = generateRefreshToken({
      id: user.id,
      email: user.email,
      userType: 'user',
    });

    // Create session
    const accessTokenHash = hashToken(accessToken);
    const refreshTokenHash = hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + parseExpiryToSeconds(config.jwt.accessExpiry) * 1000);

    await createSession({
      userId: user.id,
      userType: 'user',
      tokenHash: accessTokenHash,
      refreshTokenHash,
      deviceInfo: {
        userAgent: req.headers['user-agent'],
        ip: req.ip,
      },
      expiresAt,
    });

    // Update last login
    await updateUserLastLogin(user.id);

    logger.info('User logged in successfully', { userId: user.id, email: user.email });

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          profilePicUrl: user.profilePicUrl,
          subscriptionPlan: user.subscriptionPlan,
          mfaEnabled: user.mfaEnabled,
        },
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    logger.error('Login error', { error });
    res.status(500).json({
      success: false,
      error: 'Login failed',
    });
  }
};

/**
 * Admin Login
 * POST /api/v1/auth/admin/login
 */
export const adminLogin = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    // Find admin
    const admin = await findAdminByEmail(email);
    if (!admin) {
      res.status(401).json({
        success: false,
        error: 'Invalid email or password',
      });
      return;
    }

    // Check if admin is active
    if (!admin.isActive) {
      res.status(403).json({
        success: false,
        error: 'Admin account is deactivated',
      });
      return;
    }

    // Verify password
    const isValidPassword = await comparePassword(password, admin.passwordHash);
    if (!isValidPassword) {
      res.status(401).json({
        success: false,
        error: 'Invalid email or password',
      });
      return;
    }

    // If MFA is enabled, require MFA verification
    if (admin.mfaEnabled) {
      const mfaToken = generateSecureToken(32);
      const mfaTokenHash = hashToken(mfaToken);

      const { redisUtils } = await import('../config/redis');
      await redisUtils.setWithExpiry(`mfa:admin:${mfaTokenHash}`, admin.id, 300);

      res.status(200).json({
        success: true,
        message: 'MFA verification required',
        data: {
          mfaRequired: true,
          mfaToken,
        },
      });
      return;
    }

    // Generate tokens (shorter expiry for admins)
    const accessToken = generateAccessToken({
      id: admin.id,
      email: admin.email,
      userType: 'admin',
      role: admin.role,
    });

    const refreshToken = generateRefreshToken({
      id: admin.id,
      email: admin.email,
      userType: 'admin',
      role: admin.role,
    });

    // Create session
    const accessTokenHash = hashToken(accessToken);
    const refreshTokenHash = hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + parseExpiryToSeconds(config.jwt.accessExpiry) * 1000);

    await createSession({
      adminId: admin.id,
      userType: 'admin',
      tokenHash: accessTokenHash,
      refreshTokenHash,
      deviceInfo: {
        userAgent: req.headers['user-agent'],
        ip: req.ip,
      },
      expiresAt,
    });

    // Update last login
    await updateAdminLastLogin(admin.id);

    logger.info('Admin logged in successfully', { adminId: admin.id, email: admin.email });

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        admin: {
          id: admin.id,
          email: admin.email,
          fullName: admin.fullName,
          role: admin.role,
          mfaEnabled: admin.mfaEnabled,
        },
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    logger.error('Admin login error', { error });
    res.status(500).json({
      success: false,
      error: 'Login failed',
    });
  }
};

/**
 * Logout
 * POST /api/v1/auth/logout
 */
export const logout = async (req: Request, res: Response): Promise<void> => {
  try {
    if (req.tokenHash) {
      await deleteSession(req.tokenHash);
    }

    logger.info('User logged out', { userId: req.user?.id });

    res.status(200).json({
      success: true,
      message: 'Logout successful',
    });
  } catch (error) {
    logger.error('Logout error', { error });
    res.status(500).json({
      success: false,
      error: 'Logout failed',
    });
  }
};

/**
 * Refresh Token
 * POST /api/v1/auth/refresh
 */
export const refreshToken = async (req: Request, res: Response): Promise<void> => {
  try {
    const { refreshToken: token } = req.body;

    if (!token) {
      res.status(400).json({
        success: false,
        error: 'Refresh token is required',
      });
      return;
    }

    // Verify refresh token
    const decoded = verifyToken(token);
    if (!decoded) {
      res.status(401).json({
        success: false,
        error: 'Invalid or expired refresh token',
      });
      return;
    }

    // Generate new access token
    const newAccessToken = generateAccessToken({
      id: decoded.id,
      email: decoded.email,
      userType: decoded.userType,
      role: decoded.role,
    });

    res.status(200).json({
      success: true,
      message: 'Token refreshed successfully',
      data: {
        accessToken: newAccessToken,
      },
    });
  } catch (error) {
    logger.error('Token refresh error', { error });
    res.status(500).json({
      success: false,
      error: 'Token refresh failed',
    });
  }
};

/**
 * Setup MFA
 * POST /api/v1/auth/mfa/setup
 */
export const setupMFA = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { secret, otpauthUrl } = generateMFASecret(req.user.email);
    const qrCode = await generateQRCode(otpauthUrl);

    // Store secret temporarily (user needs to verify it)
    const { redisUtils } = await import('../config/redis');
    await redisUtils.setWithExpiry(`mfa-setup:${req.user.id}`, secret, 600); // 10 minutes

    res.status(200).json({
      success: true,
      message: 'MFA setup initiated',
      data: {
        secret,
        qrCode,
        otpauthUrl,
      },
    });
  } catch (error) {
    logger.error('MFA setup error', { error });
    res.status(500).json({
      success: false,
      error: 'MFA setup failed',
    });
  }
};

/**
 * Verify and Enable MFA
 * POST /api/v1/auth/mfa/verify
 */
export const verifyAndEnableMFA = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { token } = req.body;

    // Get temporary secret
    const { redisUtils } = await import('../config/redis');
    const secret = await redisUtils.get(`mfa-setup:${req.user.id}`);

    if (!secret) {
      res.status(400).json({
        success: false,
        error: 'MFA setup expired. Please start again.',
      });
      return;
    }

    // Verify TOTP token
    const isValid = verifyTOTP(token, secret);
    if (!isValid) {
      res.status(400).json({
        success: false,
        error: 'Invalid MFA code',
      });
      return;
    }

    // Enable MFA for user
    if (req.user.userType === 'user') {
      await updateUser(req.user.id, {
        mfaEnabled: true,
        mfaSecret: secret,
      });
    } else {
      await updateAdmin(req.user.id, {
        mfaEnabled: true,
        mfaSecret: secret,
      });
    }

    // Clear temporary secret
    await redisUtils.delete(`mfa-setup:${req.user.id}`);

    logger.info('MFA enabled', { userId: req.user.id });

    res.status(200).json({
      success: true,
      message: 'MFA enabled successfully',
    });
  } catch (error) {
    logger.error('MFA verification error', { error });
    res.status(500).json({
      success: false,
      error: 'MFA verification failed',
    });
  }
};

/**
 * Verify MFA During Login
 * POST /api/v1/auth/mfa/verify-login
 */
export const verifyMFALogin = async (req: Request, res: Response): Promise<void> => {
  try {
    const { mfaToken, token } = req.body;

    if (!mfaToken || !token) {
      res.status(400).json({
        success: false,
        error: 'MFA token and code are required',
      });
      return;
    }

    const mfaTokenHash = hashToken(mfaToken);
    const { redisUtils } = await import('../config/redis');
    
    // Try user MFA
    let userId: string | null = await redisUtils.get(`mfa:${mfaTokenHash}`);
    let isAdmin = false;

    if (!userId) {
      // Try admin MFA
      userId = await redisUtils.get(`mfa:admin:${mfaTokenHash}`);
      isAdmin = true;
    }

    if (!userId) {
      res.status(400).json({
        success: false,
        error: 'Invalid or expired MFA token',
      });
      return;
    }

    // Get user/admin
    const entity = isAdmin
      ? await findAdminById(userId)
      : await findUserByEmail((await findUserById(userId))?.email || '');

    if (!entity || !entity.mfaSecret) {
      res.status(400).json({
        success: false,
        error: 'MFA not configured',
      });
      return;
    }

    // Verify TOTP
    const isValid = verifyTOTP(token, entity.mfaSecret);
    if (!isValid) {
      res.status(400).json({
        success: false,
        error: 'Invalid MFA code',
      });
      return;
    }

    // Generate tokens
    const accessToken = generateAccessToken({
      id: entity.id,
      email: entity.email,
      userType: isAdmin ? 'admin' : 'user',
      role: isAdmin ? (entity as any).role : undefined,
    });

    const refreshToken = generateRefreshToken({
      id: entity.id,
      email: entity.email,
      userType: isAdmin ? 'admin' : 'user',
      role: isAdmin ? (entity as any).role : undefined,
    });

    // Create session
    const accessTokenHash = hashToken(accessToken);
    const refreshTokenHash = hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + parseExpiryToSeconds(config.jwt.accessExpiry) * 1000);

    await createSession({
      userId: isAdmin ? undefined : entity.id,
      adminId: isAdmin ? entity.id : undefined,
      userType: isAdmin ? 'admin' : 'user',
      tokenHash: accessTokenHash,
      refreshTokenHash,
      deviceInfo: {
        userAgent: req.headers['user-agent'],
        ip: req.ip,
      },
      expiresAt,
    });

    // Clear MFA token
    await redisUtils.delete(`mfa${isAdmin ? ':admin' : ''}:${mfaTokenHash}`);

    res.status(200).json({
      success: true,
      message: 'MFA verification successful',
      data: {
        [isAdmin ? 'admin' : 'user']: {
          id: entity.id,
          email: entity.email,
          fullName: entity.fullName,
        },
        accessToken,
        refreshToken,
      },
    });
  } catch (error) {
    logger.error('MFA login verification error', { error });
    res.status(500).json({
      success: false,
      error: 'MFA verification failed',
    });
  }
};

/**
 * Request Password Reset
 * POST /api/v1/auth/password/reset-request
 */
export const requestPasswordReset = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email } = req.body;

    const user = await findUserByEmail(email);
    if (!user) {
      // Don't reveal if email exists
      res.status(200).json({
        success: true,
        message: 'If the email exists, a password reset link has been sent.',
      });
      return;
    }

    // Generate reset token
    const resetToken = generateSecureToken(32);
    const expiresAt = new Date(Date.now() + parseExpiryToSeconds(config.security.passwordResetExpiry) * 1000);

    // Store reset token in database
    const query = `
      INSERT INTO password_reset_tokens (user_id, token, expires_at)
      VALUES ($1, $2, $3)
    `;
    await pool.query(query, [user.id, resetToken, expiresAt]);

    // Send reset email
    await sendPasswordResetEmail(user.email, resetToken, user.fullName);

    logger.info('Password reset requested', { userId: user.id });

    res.status(200).json({
      success: true,
      message: 'If the email exists, a password reset link has been sent.',
    });
  } catch (error) {
    logger.error('Password reset request error', { error });
    res.status(500).json({
      success: false,
      error: 'Password reset request failed',
    });
  }
};

/**
 * Reset Password
 * POST /api/v1/auth/password/reset
 */
export const resetPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { token, newPassword } = req.body;

    // Find reset token
    const query = `
      SELECT user_id, expires_at, used
      FROM password_reset_tokens
      WHERE token = $1 AND used = false
      LIMIT 1
    `;
    const result = await pool.query(query, [token]);

    if (result.rows.length === 0) {
      res.status(400).json({
        success: false,
        error: 'Invalid or expired reset token',
      });
      return;
    }

    const { user_id: userId, expires_at: expiresAt } = result.rows[0];

    if (new Date(expiresAt) < new Date()) {
      res.status(400).json({
        success: false,
        error: 'Reset token has expired',
      });
      return;
    }

    // Update password
    const newPasswordHash = await hashPassword(newPassword);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newPasswordHash, userId]);

    // Mark token as used
    await pool.query('UPDATE password_reset_tokens SET used = true WHERE token = $1', [token]);

    // Invalidate all existing sessions
    await deleteAllUserSessions(userId, 'user');

    logger.info('Password reset successful', { userId });

    res.status(200).json({
      success: true,
      message: 'Password reset successful. Please login with your new password.',
    });
  } catch (error) {
    logger.error('Password reset error', { error });
    res.status(500).json({
      success: false,
      error: 'Password reset failed',
    });
  }
};

