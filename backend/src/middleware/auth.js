const jwt = require('jsonwebtoken');
const User = require('../models/User');
const logger = require('../utils/logger');

/**
 * Authentication Middleware
 * Handles JWT token validation and user authentication
 */
class AuthMiddleware {
  
  /**
   * Authenticate user from JWT token
   */
  static async authenticate(req, res, next) {
    try {
      // Get token from header
      const authHeader = req.headers.authorization;
      
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
          success: false,
          error: 'Access denied. No token provided or invalid format.',
          code: 'NO_TOKEN'
        });
      }
      
      const token = authHeader.substring(7); // Remove 'Bearer ' prefix
      
      // Verify token
      let decoded;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET);
      } catch (jwtError) {
        if (jwtError.name === 'TokenExpiredError') {
          return res.status(401).json({
            success: false,
            error: 'Token expired. Please login again.',
            code: 'TOKEN_EXPIRED'
          });
        } else if (jwtError.name === 'JsonWebTokenError') {
          return res.status(401).json({
            success: false,
            error: 'Invalid token.',
            code: 'INVALID_TOKEN'
          });
        } else {
          throw jwtError;
        }
      }
      
      // Get user from database
      const user = await User.findById(decoded.userId);
      
      if (!user) {
        return res.status(401).json({
          success: false,
          error: 'User not found. Please login again.',
          code: 'USER_NOT_FOUND'
        });
      }
      
      // Check if user account is active
      if (user.status !== 'active') {
        return res.status(401).json({
          success: false,
          error: `Account is ${user.status}. Please contact support.`,
          code: 'ACCOUNT_INACTIVE'
        });
      }
      
      // Check if account is locked
      if (user.isLocked) {
        return res.status(401).json({
          success: false,
          error: 'Account is temporarily locked due to failed login attempts.',
          code: 'ACCOUNT_LOCKED'
        });
      }
      
      // Add user to request object
      req.user = user;
      
      // Log authentication
      logger.auth(`User ${user.email} authenticated successfully`, {
        userId: user._id,
        role: user.role,
        ip: req.ip
      });
      
      next();
    } catch (error) {
      logger.error('Authentication error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error during authentication.',
        code: 'AUTH_ERROR'
      });
    }
  }
  
  /**
   * Optional authentication - doesn't fail if no token
   */
  static async optionalAuth(req, res, next) {
    try {
      const authHeader = req.headers.authorization;
      
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.substring(7);
        
        try {
          const decoded = jwt.verify(token, process.env.JWT_SECRET);
          const user = await User.findById(decoded.userId);
          
          if (user && user.status === 'active' && !user.isLocked) {
            req.user = user;
          }
        } catch (jwtError) {
          // Ignore token errors in optional auth
        }
      }
      
      next();
    } catch (error) {
      logger.error('Optional authentication error:', error);
      next(); // Continue even if error occurs
    }
  }
  
  /**
   * Authorize user roles
   */
  static authorize(...roles) {
    return (req, res, next) => {
      try {
        if (!req.user) {
          return res.status(401).json({
            success: false,
            error: 'Authentication required.',
            code: 'AUTH_REQUIRED'
          });
        }
        
        if (!roles.includes(req.user.role)) {
          logger.security('Unauthorized access attempt', {
            userId: req.user._id,
            userRole: req.user.role,
            requiredRoles: roles,
            endpoint: req.originalUrl,
            ip: req.ip
          });
          
          return res.status(403).json({
            success: false,
            error: 'Insufficient permissions.',
            code: 'INSUFFICIENT_PERMISSIONS'
          });
        }
        
        next();
      } catch (error) {
        logger.error('Authorization error:', error);
        res.status(500).json({
          success: false,
          error: 'Internal server error during authorization.',
          code: 'AUTH_ERROR'
        });
      }
    };
  }
  
  /**
   * Check if user owns the resource or has admin role
   */
  static checkOwnership(resourceIdParam = 'id', userIdField = 'userId') {
    return async (req, res, next) => {
      try {
        if (!req.user) {
          return res.status(401).json({
            success: false,
            error: 'Authentication required.',
            code: 'AUTH_REQUIRED'
          });
        }
        
        // Admin can access anything
        if (req.user.role === 'admin') {
          return next();
        }
        
        const resourceId = req.params[resourceIdParam];
        const userId = req.user._id.toString();
        
        // If checking ownership of user profile
        if (resourceIdParam === 'id' && req.route.path.includes('/profile')) {
          if (resourceId !== userId) {
            return res.status(403).json({
              success: false,
              error: 'You can only access your own profile.',
              code: 'OWNERSHIP_VIOLATION'
            });
          }
        }
        
        next();
      } catch (error) {
        logger.error('Ownership check error:', error);
        res.status(500).json({
          success: false,
          error: 'Internal server error during ownership check.',
          code: 'AUTH_ERROR'
        });
      }
    };
  }
  
  /**
   * Rate limiting for authentication endpoints
   */
  static authRateLimit(maxAttempts = 5, windowMinutes = 15) {
    const attempts = new Map();
    
    return (req, res, next) => {
      const clientId = req.ip + (req.body.email || '');
      const now = Date.now();
      const windowMs = windowMinutes * 60 * 1000;
      
      if (attempts.has(clientId)) {
        const clientAttempts = attempts.get(clientId);
        
        // Remove old attempts outside the window
        const recentAttempts = clientAttempts.filter(
          timestamp => now - timestamp < windowMs
        );
        
        if (recentAttempts.length >= maxAttempts) {
          logger.security('Rate limit exceeded for authentication', {
            ip: req.ip,
            email: req.body.email,
            attempts: recentAttempts.length
          });
          
          return res.status(429).json({
            success: false,
            error: `Too many attempts. Please try again in ${windowMinutes} minutes.`,
            code: 'RATE_LIMIT_EXCEEDED',
            retryAfter: windowMinutes * 60
          });
        }
        
        attempts.set(clientId, recentAttempts);
      }
      
      // Record this attempt
      const clientAttempts = attempts.get(clientId) || [];
      clientAttempts.push(now);
      attempts.set(clientId, clientAttempts);
      
      next();
    };
  }
  
  /**
   * Verify wallet ownership
   */
  static async verifyWalletOwnership(req, res, next) {
    try {
      if (!req.user || !req.user.walletAddress) {
        return res.status(400).json({
          success: false,
          error: 'User must have a wallet address configured.',
          code: 'NO_WALLET'
        });
      }
      
      // Additional wallet verification can be added here
      // For now, we trust the wallet address in the user profile
      
      next();
    } catch (error) {
      logger.error('Wallet verification error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error during wallet verification.',
        code: 'WALLET_ERROR'
      });
    }
  }
  
  /**
   * Check user verification status
   */
  static checkVerification(req, res, next) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required.',
          code: 'AUTH_REQUIRED'
        });
      }
      
      if (!req.user.isVerified) {
        return res.status(403).json({
          success: false,
          error: 'Account verification required. Please verify your email address.',
          code: 'VERIFICATION_REQUIRED'
        });
      }
      
      next();
    } catch (error) {
      logger.error('Verification check error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error during verification check.',
        code: 'AUTH_ERROR'
      });
    }
  }
  
  /**
   * Check KYC status for sensitive operations
   */
  static checkKYC(req, res, next) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required.',
          code: 'AUTH_REQUIRED'
        });
      }
      
      if (req.user.kycStatus !== 'verified') {
        return res.status(403).json({
          success: false,
          error: 'KYC verification required for this operation.',
          code: 'KYC_REQUIRED',
          kycStatus: req.user.kycStatus
        });
      }
      
      next();
    } catch (error) {
      logger.error('KYC check error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error during KYC check.',
        code: 'AUTH_ERROR'
      });
    }
  }
}

module.exports = AuthMiddleware;