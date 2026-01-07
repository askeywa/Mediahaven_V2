import { body, ValidationChain, validationResult } from 'express-validator';
import { Request, Response, NextFunction } from 'express';
import { validatePasswordStrength } from '../utils/password';

/**
 * Middleware to handle validation errors
 */
export const handleValidationErrors = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array().map(err => ({
        field: err.type === 'field' ? err.path : undefined,
        message: err.msg,
      })),
    });
    return;
  }

  next();
};

/**
 * User registration validation
 */
export const validateRegistration: ValidationChain[] = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .custom((value) => {
      const validation = validatePasswordStrength(value);
      if (!validation.valid) {
        throw new Error(validation.errors.join(', '));
      }
      return true;
    }),
  body('fullName')
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Full name must be between 2 and 255 characters')
    .matches(/^[a-zA-Z\s]+$/)
    .withMessage('Full name can only contain letters and spaces'),
];

/**
 * Login validation
 */
export const validateLogin: ValidationChain[] = [
  body('email').trim().isEmail().withMessage('Please provide a valid email address').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

/**
 * Password reset request validation
 */
export const validatePasswordResetRequest: ValidationChain[] = [
  body('email').trim().isEmail().withMessage('Please provide a valid email address').normalizeEmail(),
];

/**
 * Password reset validation
 */
export const validatePasswordReset: ValidationChain[] = [
  body('token').notEmpty().withMessage('Reset token is required'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .custom((value) => {
      const validation = validatePasswordStrength(value);
      if (!validation.valid) {
        throw new Error(validation.errors.join(', '));
      }
      return true;
    }),
];

/**
 * MFA verification validation
 */
export const validateMFAVerification: ValidationChain[] = [
  body('token')
    .isLength({ min: 6, max: 6 })
    .withMessage('MFA token must be 6 digits')
    .isNumeric()
    .withMessage('MFA token must contain only numbers'),
];

/**
 * Profile update validation
 */
export const validateProfileUpdate: ValidationChain[] = [
  body('fullName')
    .optional()
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Full name must be between 2 and 255 characters'),
  body('profilePicUrl').optional().isURL().withMessage('Profile picture must be a valid URL'),
];

/**
 * Admin creation validation
 */
export const validateAdminCreation: ValidationChain[] = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address')
    .normalizeEmail(),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .custom((value) => {
      const validation = validatePasswordStrength(value);
      if (!validation.valid) {
        throw new Error(validation.errors.join(', '));
      }
      return true;
    }),
  body('fullName')
    .trim()
    .isLength({ min: 2, max: 255 })
    .withMessage('Full name must be between 2 and 255 characters'),
  body('role')
    .isIn(['super_admin', 'admin'])
    .withMessage('Role must be either super_admin or admin'),
];

