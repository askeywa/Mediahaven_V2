import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import {
  validateRegistration,
  validateLogin,
  validatePasswordResetRequest,
  validatePasswordReset,
  validateMFAVerification,
  handleValidationErrors,
} from '../middleware/validation.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  registerLimiter,
  loginLimiter,
  passwordResetLimiter,
} from '../middleware/rateLimiter.middleware';

const router = Router();

/**
 * Public Routes
 */

// User Registration
router.post(
  '/register',
  registerLimiter,
  validateRegistration,
  handleValidationErrors,
  authController.register
);

// User Login
router.post(
  '/login',
  loginLimiter,
  validateLogin,
  handleValidationErrors,
  authController.login
);

// Admin Login
router.post(
  '/admin/login',
  loginLimiter,
  validateLogin,
  handleValidationErrors,
  authController.adminLogin
);

// Refresh Token
router.post('/refresh', authController.refreshToken);

// Password Reset Request
router.post(
  '/password/reset-request',
  passwordResetLimiter,
  validatePasswordResetRequest,
  handleValidationErrors,
  authController.requestPasswordReset
);

// Password Reset
router.post(
  '/password/reset',
  validatePasswordReset,
  handleValidationErrors,
  authController.resetPassword
);

// MFA Login Verification
router.post(
  '/mfa/verify-login',
  validateMFAVerification,
  handleValidationErrors,
  authController.verifyMFALogin
);

/**
 * Protected Routes (require authentication)
 */

// Logout
router.post('/logout', authenticate, authController.logout);

// Setup MFA
router.post('/mfa/setup', authenticate, authController.setupMFA);

// Verify and Enable MFA
router.post(
  '/mfa/verify',
  authenticate,
  validateMFAVerification,
  handleValidationErrors,
  authController.verifyAndEnableMFA
);

export default router;

