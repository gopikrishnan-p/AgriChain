const logger = require('../utils/logger');

/**
 * Global Error Handler Middleware
 * Handles all errors in a centralized manner
 */
class ErrorHandler extends Error {
  constructor(message, statusCode, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Async error handler wrapper
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

/**
 * Global error handling middleware
 */
const errorHandler = (error, req, res, next) => {
  let err = { ...error };
  err.message = error.message;
  
  // Log error details
  logger.error('Error Handler:', {
    message: err.message,
    stack: error.stack,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user ? req.user._id : null
  });
  
  // Mongoose bad ObjectId
  if (error.name === 'CastError') {
    const message = 'Invalid resource ID format';
    err = new ErrorHandler(message, 400, 'INVALID_ID');
  }
  
  // Mongoose duplicate key error
  if (error.code === 11000) {
    const field = Object.keys(error.keyValue)[0];
    const value = Object.values(error.keyValue)[0];
    const message = `Duplicate value for field '${field}': ${value}. Please use another value.`;
    err = new ErrorHandler(message, 400, 'DUPLICATE_FIELD');
  }
  
  // Mongoose validation error
  if (error.name === 'ValidationError') {
    const messages = Object.values(error.errors).map(val => val.message);
    const message = `Validation Error: ${messages.join(', ')}`;
    err = new ErrorHandler(message, 400, 'VALIDATION_ERROR');
  }
  
  // JWT errors
  if (error.name === 'JsonWebTokenError') {
    const message = 'Invalid token. Please log in again.';
    err = new ErrorHandler(message, 401, 'INVALID_TOKEN');
  }
  
  if (error.name === 'TokenExpiredError') {
    const message = 'Token expired. Please log in again.';
    err = new ErrorHandler(message, 401, 'TOKEN_EXPIRED');
  }
  
  // Algorand SDK errors
  if (error.message && error.message.includes('algod')) {
    const message = 'Blockchain connection error. Please try again later.';
    err = new ErrorHandler(message, 503, 'BLOCKCHAIN_ERROR');
  }
  
  // MongoDB connection errors
  if (error.name === 'MongooseError' || error.name === 'MongoError') {
    const message = 'Database connection error. Please try again later.';
    err = new ErrorHandler(message, 503, 'DATABASE_ERROR');
  }
  
  // File upload errors
  if (error.code === 'LIMIT_FILE_SIZE') {
    const message = 'File too large. Maximum size allowed is 5MB.';
    err = new ErrorHandler(message, 400, 'FILE_TOO_LARGE');
  }
  
  if (error.code === 'LIMIT_UNEXPECTED_FILE') {
    const message = 'Unexpected file field. Please check the file upload requirements.';
    err = new ErrorHandler(message, 400, 'UNEXPECTED_FILE');
  }
  
  // Rate limiting errors
  if (error.statusCode === 429) {
    const message = 'Too many requests. Please try again later.';
    err = new ErrorHandler(message, 429, 'RATE_LIMIT_EXCEEDED');
  }
  
  // Default error response
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  const code = err.code || 'INTERNAL_ERROR';
  
  // Prepare error response
  const errorResponse = {
    success: false,
    error: message,
    code: code
  };
  
  // Add additional info in development mode
  if (process.env.NODE_ENV === 'development') {
    errorResponse.stack = error.stack;
    errorResponse.details = {
      name: error.name,
      originalMessage: error.message,
      statusCode: statusCode
    };
  }
  
  // Add request ID for tracking
  if (req.requestId) {
    errorResponse.requestId = req.requestId;
  }
  
  // Send error response
  res.status(statusCode).json(errorResponse);
};

/**
 * 404 Not Found handler
 */
const notFound = (req, res, next) => {
  const message = `Route not found: ${req.method} ${req.originalUrl}`;
  const error = new ErrorHandler(message, 404, 'ROUTE_NOT_FOUND');
  next(error);
};

/**
 * Validation error formatter
 */
const formatValidationErrors = (errors) => {
  const formatted = {};
  
  Object.keys(errors).forEach(field => {
    if (errors[field].message) {
      formatted[field] = errors[field].message;
    }
  });
  
  return formatted;
};

/**
 * Create standardized API responses
 */
const createResponse = {
  success: (res, message, data = null, statusCode = 200) => {
    const response = {
      success: true,
      message: message
    };
    
    if (data !== null) {
      response.data = data;
    }
    
    return res.status(statusCode).json(response);
  },
  
  error: (res, message, statusCode = 500, code = null, details = null) => {
    const response = {
      success: false,
      error: message
    };
    
    if (code) {
      response.code = code;
    }
    
    if (details) {
      response.details = details;
    }
    
    return res.status(statusCode).json(response);
  },
  
  paginated: (res, data, pagination, message = 'Data retrieved successfully') => {
    return res.status(200).json({
      success: true,
      message: message,
      data: data,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total: pagination.total,
        pages: Math.ceil(pagination.total / pagination.limit),
        hasNextPage: pagination.page < Math.ceil(pagination.total / pagination.limit),
        hasPrevPage: pagination.page > 1
      }
    });
  }
};

/**
 * Handle uncaught exceptions
 */
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception - Shutting down...', error);
  process.exit(1);
});

/**
 * Handle unhandled promise rejections
 */
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection - Shutting down...', {
    reason: reason,
    promise: promise
  });
  process.exit(1);
});

module.exports = {
  ErrorHandler,
  asyncHandler,
  errorHandler,
  notFound,
  formatValidationErrors,
  createResponse
};