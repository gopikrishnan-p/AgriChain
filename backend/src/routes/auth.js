const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');

const User = require('../models/User');
const { ErrorHandler, asyncHandler, createResponse } = require('../middleware/errorHandler');
const AuthMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');

/**
 * @route   POST /api/v1/auth/register
 * @desc    Register new user (farmer, buyer, certifier)
 * @access  Public
 */
router.post('/register', [
  // Validation middleware
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters long'),
  body('firstName').trim().isLength({ min: 2 }).withMessage('First name must be at least 2 characters'),
  body('lastName').trim().isLength({ min: 2 }).withMessage('Last name must be at least 2 characters'),
  body('phoneNumber').isMobilePhone('any').withMessage('Please provide a valid phone number'),
  body('role').isIn(['farmer', 'buyer', 'certifier']).withMessage('Invalid user role'),
  
  AuthMiddleware.authRateLimit(5, 15), // 5 attempts per 15 minutes
  
  asyncHandler(async (req, res) => {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { email, password, firstName, lastName, phoneNumber, role, address, ...profileData } = req.body;
    
    // Check if user already exists
    const existingUser = await User.findOne({ 
      $or: [{ email }, { phoneNumber }] 
    });
    
    if (existingUser) {
      const field = existingUser.email === email ? 'email' : 'phone number';
      return createResponse.error(res, `User with this ${field} already exists`, 400, 'USER_EXISTS');
    }
    
    // Create new user
    const userData = {
      email,
      password,
      firstName,
      lastName,
      phoneNumber,
      role,
      address,
      status: 'pending' // Requires email verification
    };
    
    // Add role-specific profile data
    if (role === 'farmer' && profileData.farmerProfile) {
      userData.farmerProfile = profileData.farmerProfile;
    } else if (role === 'buyer' && profileData.buyerProfile) {
      userData.buyerProfile = profileData.buyerProfile;
    } else if (role === 'certifier' && profileData.certifierProfile) {
      userData.certifierProfile = profileData.certifierProfile;
    }
    
    const user = new User(userData);
    
    // Generate wallet address for the user
    try {
      const walletInfo = user.generateWallet();
      logger.blockchain(`Wallet generated for user ${email}`, { 
        address: walletInfo.address,
        userId: user._id 
      });
    } catch (walletError) {
      logger.error('Failed to generate wallet:', walletError);
      // Continue registration even if wallet generation fails
    }
    
    // Generate email verification token
    const verificationToken = crypto.randomBytes(32).toString('hex');
    user.emailVerificationToken = crypto.createHash('sha256').update(verificationToken).digest('hex');
    user.emailVerificationExpires = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
    
    await user.save();
    
    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '7d' }
    );
    
    // TODO: Send verification email
    // await sendVerificationEmail(user.email, verificationToken);
    
    logger.auth(`User registered successfully`, {
      userId: user._id,
      email: user.email,
      role: user.role,
      ip: req.ip
    });
    
    createResponse.success(res, 'User registered successfully. Please check your email for verification.', {
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        status: user.status,
        walletAddress: user.walletAddress
      },
      token
    }, 201);
  })
]);

/**
 * @route   POST /api/v1/auth/login
 * @desc    User login
 * @access  Public
 */
router.post('/login', [
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').notEmpty().withMessage('Password is required'),
  
  AuthMiddleware.authRateLimit(5, 15),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { email, password } = req.body;
    
    // Find user and include password field
    const user = await User.findOne({ email }).select('+password');
    
    if (!user) {
      return createResponse.error(res, 'Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }
    
    // Check if account is locked
    if (user.isLocked) {
      return createResponse.error(res, 'Account temporarily locked due to too many failed login attempts', 423, 'ACCOUNT_LOCKED');
    }
    
    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    
    if (!isPasswordValid) {
      // Increment failed login attempts
      await user.incLoginAttempts();
      
      logger.security('Failed login attempt', {
        email: email,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        failedAttempts: user.failedLoginAttempts + 1
      });
      
      return createResponse.error(res, 'Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }
    
    // Reset failed login attempts on successful login
    await user.resetLoginAttempts();
    
    // Generate JWT token
    const token = jwt.sign(
      { userId: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRE || '7d' }
    );
    
    logger.auth(`User logged in successfully`, {
      userId: user._id,
      email: user.email,
      role: user.role,
      ip: req.ip
    });
    
    createResponse.success(res, 'Login successful', {
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        status: user.status,
        isVerified: user.isVerified,
        walletAddress: user.walletAddress
      },
      token
    });
  })
]);

/**
 * @route   POST /api/v1/auth/verify-email
 * @desc    Verify email address
 * @access  Public
 */
router.post('/verify-email', [
  body('token').notEmpty().withMessage('Verification token is required'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { token } = req.body;
    
    // Hash the token to compare with stored hash
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    
    const user = await User.findOne({
      emailVerificationToken: hashedToken,
      emailVerificationExpires: { $gt: Date.now() }
    });
    
    if (!user) {
      return createResponse.error(res, 'Invalid or expired verification token', 400, 'INVALID_TOKEN');
    }
    
    // Update user verification status
    user.isVerified = true;
    user.status = 'active';
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;
    
    await user.save();
    
    logger.auth(`Email verified successfully`, {
      userId: user._id,
      email: user.email
    });
    
    createResponse.success(res, 'Email verified successfully. Your account is now active.');
  })
]);

/**
 * @route   POST /api/v1/auth/forgot-password
 * @desc    Send password reset email
 * @access  Public
 */
router.post('/forgot-password', [
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  
  AuthMiddleware.authRateLimit(3, 60), // 3 attempts per hour
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { email } = req.body;
    
    const user = await User.findOne({ email });
    
    if (!user) {
      // Don't reveal if email exists or not
      return createResponse.success(res, 'If the email exists, a password reset link has been sent.');
    }
    
    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    user.passwordResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
    
    await user.save();
    
    // TODO: Send password reset email
    // await sendPasswordResetEmail(user.email, resetToken);
    
    logger.auth(`Password reset requested`, {
      userId: user._id,
      email: user.email,
      ip: req.ip
    });
    
    createResponse.success(res, 'Password reset link has been sent to your email.');
  })
]);

/**
 * @route   POST /api/v1/auth/reset-password
 * @desc    Reset password with token
 * @access  Public
 */
router.post('/reset-password', [
  body('token').notEmpty().withMessage('Reset token is required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters long'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { token, password } = req.body;
    
    // Hash the token to compare with stored hash
    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    
    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: Date.now() }
    }).select('+password');
    
    if (!user) {
      return createResponse.error(res, 'Invalid or expired reset token', 400, 'INVALID_TOKEN');
    }
    
    // Update password
    user.password = password;
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    
    // Reset failed login attempts
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    
    await user.save();
    
    logger.auth(`Password reset successfully`, {
      userId: user._id,
      email: user.email,
      ip: req.ip
    });
    
    createResponse.success(res, 'Password reset successfully. You can now login with your new password.');
  })
]);

/**
 * @route   GET /api/v1/auth/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/me', AuthMiddleware.authenticate, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate('farmerProfile.certifications');
  
  createResponse.success(res, 'User profile retrieved successfully', {
    user: user
  });
}));

/**
 * @route   POST /api/v1/auth/refresh
 * @desc    Refresh JWT token
 * @access  Private
 */
router.post('/refresh', AuthMiddleware.authenticate, asyncHandler(async (req, res) => {
  const user = req.user;
  
  // Generate new token
  const token = jwt.sign(
    { userId: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
  
  createResponse.success(res, 'Token refreshed successfully', {
    token,
    user: {
      id: user._id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status
    }
  });
}));

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Logout user (client-side token invalidation)
 * @access  Private
 */
router.post('/logout', AuthMiddleware.authenticate, asyncHandler(async (req, res) => {
  // In a more sophisticated system, you might want to blacklist the token
  // For now, we'll just log the logout event
  
  logger.auth(`User logged out`, {
    userId: req.user._id,
    email: req.user.email,
    ip: req.ip
  });
  
  createResponse.success(res, 'Logged out successfully');
}));

/**
 * @route   PUT /api/v1/auth/change-password
 * @desc    Change password for authenticated user
 * @access  Private
 */
router.put('/change-password', [
  AuthMiddleware.authenticate,
  body('currentPassword').notEmpty().withMessage('Current password is required'),
  body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters long'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { currentPassword, newPassword } = req.body;
    
    // Get user with password
    const user = await User.findById(req.user._id).select('+password');
    
    // Verify current password
    const isCurrentPasswordValid = await user.comparePassword(currentPassword);
    
    if (!isCurrentPasswordValid) {
      return createResponse.error(res, 'Current password is incorrect', 400, 'INVALID_PASSWORD');
    }
    
    // Update password
    user.password = newPassword;
    await user.save();
    
    logger.auth(`Password changed successfully`, {
      userId: user._id,
      email: user.email,
      ip: req.ip
    });
    
    createResponse.success(res, 'Password changed successfully');
  })
]);

module.exports = router;