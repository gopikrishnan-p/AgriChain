const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const hpp = require('hpp');
require('dotenv').config();

// Import middleware and utilities
const logger = require('./utils/logger');
const { ErrorHandler, createResponse } = require('./middleware/errorHandler');
// const DatabaseService = require('./services/databaseService');
const DatabaseService = require('./services/mockDatabaseService');

// Import routes (testing original auth with mock database)
const authRoutes = require('./routes/auth');
const farmerRoutes = require('./routes/farmer-simple');
const buyerRoutes = require('./routes/buyer-simple');
const consumerRoutes = require('./routes/consumer-simple');
// const cropRoutes = require('./routes/crop');
// const paymentRoutes = require('./routes/payment');
// const qrRoutes = require('./routes/qr');
// const certificationRoutes = require('./routes/certification');

// Initialize Express app
const app = express();

// Trust proxy for accurate IP addresses when behind a reverse proxy
app.set('trust proxy', 1);

// ===== SECURITY MIDDLEWARE =====

// Set security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false // Allow embedding for QR codes, etc.
}));

// CORS configuration
const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests from allowed origins or no origin (mobile apps)
    const allowedOrigins = process.env.ALLOWED_ORIGINS ? 
      process.env.ALLOWED_ORIGINS.split(',') : 
      ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002'];
    
    if (!origin || allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200
};

app.use(cors(corsOptions));

// Compression middleware
app.use(compression());

// General rate limiting
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.',
    code: 'RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/', generalLimiter);

// ===== PARSING MIDDLEWARE =====

// Body parsing middleware
app.use(express.json({ 
  limit: '10mb',
  verify: (req, res, buf) => {
    req.rawBody = buf;
  }
}));

app.use(express.urlencoded({ 
  extended: true, 
  limit: '10mb' 
}));

// Data sanitization against NoSQL query injection
app.use(mongoSanitize());

// Data sanitization against XSS
app.use(xss());

// Prevent parameter pollution
app.use(hpp({
  whitelist: ['sort', 'fields', 'page', 'limit', 'stage', 'status', 'cropName', 'variety']
}));

// ===== LOGGING MIDDLEWARE =====

// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  
  // Log request details
  logger.http(`${req.method} ${req.originalUrl}`, {
    method: req.method,
    url: req.originalUrl,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    contentLength: req.get('Content-Length'),
    timestamp: new Date().toISOString()
  });
  
  // Log response details when finished
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.http(`${req.method} ${req.originalUrl} - ${res.statusCode}`, {
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      duration,
      ip: req.ip,
      contentLength: res.get('Content-Length')
    });
  });
  
  next();
});

// ===== HEALTH CHECK =====

app.get('/health', (req, res) => {
  const healthcheck = {
    uptime: process.uptime(),
    message: 'OK',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    version: process.env.APP_VERSION || '1.0.0'
  };
  
  res.status(200).json(healthcheck);
});

app.get('/api/health', async (req, res) => {
  try {
    // Check database connection
    const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
    
    const healthcheck = {
      status: 'OK',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
      version: process.env.APP_VERSION || '1.0.0',
      services: {
        database: {
          status: dbStatus,
          name: 'MongoDB'
        },
        blockchain: {
          status: process.env.ALGORAND_TOKEN ? 'configured' : 'not_configured',
          name: 'Algorand'
        }
      }
    };
    
    res.status(200).json(healthcheck);
  } catch (error) {
    const healthcheck = {
      status: 'ERROR',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      error: error.message
    };
    
    res.status(503).json(healthcheck);
  }
});

// ===== API ROUTES =====

// API version info
app.get('/api', (req, res) => {
  createResponse.success(res, 'AgriChain API v1.0', {
    name: 'AgriChain API',
    version: '1.0.0',
    description: 'Blockchain-Powered Crop Traceability & Farmer Payments',
    endpoints: {
      auth: '/api/v1/auth',
      farmer: '/api/v1/farmer',
      buyer: '/api/v1/buyer',
      consumer: '/api/v1/consumer',
      health: '/api/health',
      docs: '/api/docs'
    },
    blockchain: {
      network: 'Algorand Testnet',
      features: ['Crop Traceability', 'Smart Contracts', 'Escrow Payments']
    }
  });
});

// Mount API routes (v1 versioned) - simplified versions for testing
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/farmer', farmerRoutes);
app.use('/api/v1/buyer', buyerRoutes);
app.use('/api/v1/consumer', consumerRoutes);
// app.use('/api/v1/crops', cropRoutes);
// app.use('/api/v1/payments', paymentRoutes);
// app.use('/api/v1/qr', qrRoutes);
// app.use('/api/v1/certifications', certificationRoutes);

// Mount API routes (backward compatibility - no version prefix) - simplified versions for testing
app.use('/api/auth', authRoutes);
app.use('/api/farmer', farmerRoutes);
app.use('/api/buyer', buyerRoutes);
app.use('/api/consumer', consumerRoutes);
// app.use('/api/crops', cropRoutes);
// app.use('/api/payments', paymentRoutes);
// app.use('/api/qr', qrRoutes);
// app.use('/api/certifications', certificationRoutes);

// ===== ROUTE DEBUGGING =====

// List all available routes (helpful for debugging)
app.get('/api/routes', (req, res) => {
  const routes = [];
  
  app._router.stack.forEach((middleware) => {
    if (middleware.route) {
      // Direct route
      routes.push({
        path: middleware.route.path,
        methods: Object.keys(middleware.route.methods)
      });
    } else if (middleware.name === 'router') {
      // Router middleware
      middleware.handle.stack.forEach((handler) => {
        if (handler.route) {
          const fullPath = middleware.regexp.source
            .replace('\\/?', '')
            .replace('(?=\\/|$)', '')
            .replace(/\\/g, '')
            .replace('^', '') + handler.route.path;
          
          routes.push({
            path: fullPath.replace(/\$.*/, ''),
            methods: Object.keys(handler.route.methods)
          });
        }
      });
    }
  });
  
  createResponse.success(res, 'Available API routes', {
    totalRoutes: routes.length,
    routes: routes.sort((a, b) => a.path.localeCompare(b.path)),
    note: 'This endpoint helps debug available routes'
  });
});

// ===== API DOCUMENTATION =====

// Simple API documentation endpoint
app.get('/api/docs', (req, res) => {
  const apiDocs = {
    title: 'AgriChain API Documentation',
    version: '1.0.0',
    description: 'Comprehensive API for blockchain-powered crop traceability and farmer payments',
    baseUrl: `${req.protocol}://${req.get('host')}/api/v1`,
    endpoints: {
      authentication: {
        'POST /auth/register': 'Register a new user (farmer, buyer, certifier)',
        'POST /auth/login': 'User login',
        'POST /auth/verify-email': 'Verify email address',
        'POST /auth/forgot-password': 'Request password reset',
        'POST /auth/reset-password': 'Reset password with token',
        'GET /auth/me': 'Get current user profile',
        'POST /auth/refresh': 'Refresh JWT token',
        'POST /auth/logout': 'Logout user'
      },
      farmer: {
        'POST /farmer/crops': 'Register a new crop on blockchain',
        'GET /farmer/crops': 'Get all crops for farmer',
        'GET /farmer/crops/:cropId': 'Get specific crop details',
        'PUT /farmer/crops/:cropId/stage': 'Update crop supply chain stage',
        'POST /farmer/crops/:cropId/quality': 'Add quality assurance data',
        'GET /farmer/dashboard': 'Get farmer dashboard statistics',
        'PUT /farmer/profile': 'Update farmer profile'
      },
      buyer: {
        'GET /buyer/crops': 'Browse available crops for purchase',
        'GET /buyer/crops/:cropId': 'Get detailed crop information',
        'POST /buyer/orders': 'Create purchase order with escrow',
        'GET /buyer/orders': 'Get all purchase orders',
        'GET /buyer/orders/:orderId': 'Get specific order details',
        'POST /buyer/orders/:orderId/confirm-delivery': 'Confirm delivery and release payment',
        'POST /buyer/orders/:orderId/dispute': 'Raise a dispute for an order',
        'GET /buyer/dashboard': 'Get buyer dashboard statistics',
        'PUT /buyer/profile': 'Update buyer profile'
      },
      consumer: {
        'GET /consumer/crops/trace/:cropId': 'Get complete crop traceability (Public)',
        'GET /consumer/crops/search': 'Search crops by criteria (Public)',
        'GET /consumer/qr/:qrCode': 'Get crop info by QR code (Public)',
        'GET /consumer/farmers/:farmerId': 'Get public farmer profile (Public)',
        'GET /consumer/stats': 'Get platform statistics (Public)',
        'POST /consumer/feedback': 'Submit platform feedback (Public)'
      }
    },
    authentication: {
      type: 'Bearer Token (JWT)',
      header: 'Authorization: Bearer <token>',
      note: 'Most endpoints require authentication except consumer endpoints'
    },
    responseFormat: {
      success: {
        success: true,
        message: 'Operation successful',
        data: 'Response data object'
      },
      error: {
        success: false,
        message: 'Error description',
        error: 'ERROR_CODE',
        details: 'Additional error details (optional)'
      }
    }
  };
  
  res.status(200).json(apiDocs);
});

// ===== ROOT ENDPOINT =====

// Welcome endpoint
app.get('/', (req, res) => {
  createResponse.success(res, 'Welcome to AgriChain API', {
    message: '🌱 Welcome to AgriChain - Blockchain-Powered Crop Traceability & Farmer Payments',
    description: 'A comprehensive platform connecting farmers, buyers, and consumers through transparent supply chain tracking',
    version: process.env.APP_VERSION || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    features: [
      'Blockchain-based crop traceability',
      'Automated farmer payments',
      'QR code crop scanning',
      'Supply chain transparency',
      'Organic certification verification'
    ],
    endpoints: {
      api: `${req.protocol}://${req.get('host')}/api/v1`,
      docs: `${req.protocol}://${req.get('host')}/api/docs`,
      health: `${req.protocol}://${req.get('host')}/health`
    },
    quickStart: {
      'Browse Crops': `${req.protocol}://${req.get('host')}/api/v1/consumer/crops/search`,
      'API Documentation': `${req.protocol}://${req.get('host')}/api/docs`,
      'Health Check': `${req.protocol}://${req.get('host')}/health`,
      'Platform Stats': `${req.protocol}://${req.get('host')}/api/v1/consumer/stats`
    }
  });
});

// ===== 404 HANDLER =====

app.all('*', (req, res, next) => {
  const error = new ErrorHandler(`Route ${req.originalUrl} not found`, 404, 'ROUTE_NOT_FOUND');
  next(error);
});

// ===== ERROR HANDLING MIDDLEWARE =====

app.use((error, req, res, next) => {
  let err = { ...error };
  err.message = error.message;
  
  // Log error
  logger.error(`Error ${error.statusCode || 500}: ${error.message}`, {
    error: error.message,
    stack: error.stack,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });
  
  // Mongoose bad ObjectId
  if (error.name === 'CastError') {
    const message = 'Invalid resource ID format';
    err = new ErrorHandler(message, 400, 'INVALID_ID');
  }
  
  // Mongoose duplicate key
  if (error.code === 11000) {
    const field = Object.keys(error.keyValue)[0];
    const message = `Duplicate field value: ${field}`;
    err = new ErrorHandler(message, 400, 'DUPLICATE_FIELD');
  }
  
  // Mongoose validation error
  if (error.name === 'ValidationError') {
    const message = Object.values(error.errors).map(val => val.message).join(', ');
    err = new ErrorHandler(message, 400, 'VALIDATION_ERROR');
  }
  
  // JWT errors
  if (error.name === 'JsonWebTokenError') {
    const message = 'Invalid token';
    err = new ErrorHandler(message, 401, 'INVALID_TOKEN');
  }
  
  if (error.name === 'TokenExpiredError') {
    const message = 'Token expired';
    err = new ErrorHandler(message, 401, 'TOKEN_EXPIRED');
  }
  
  // Send error response
  createResponse.error(res, 
    err.message || 'Internal server error', 
    err.statusCode || 500, 
    err.code || 'INTERNAL_ERROR'
  );
});

// ===== DATABASE CONNECTION =====

async function connectDatabase() {
  try {
    const dbService = new DatabaseService();
    await dbService.connect();
    logger.info('Database connected successfully');
  } catch (error) {
    logger.error('Database connection failed:', error);
    process.exit(1);
  }
}

// ===== SERVER STARTUP =====

async function startServer() {
  try {
    // Connect to database
    await connectDatabase();
    
    // Start server
    const PORT = process.env.PORT || 5000;
    const server = app.listen(PORT, () => {
      logger.info(`Server started successfully`, {
        port: PORT,
        environment: process.env.NODE_ENV || 'development',
        mongoUri: process.env.MONGO_URI ? 'configured' : 'not configured',
        algorandConfig: process.env.ALGORAND_TOKEN ? 'configured' : 'not configured'
      });
      
      console.log(`
╔══════════════════════════════════════════════════════════╗
║                    🌾 AGRICHAIN API 🌾                    ║
║                                                          ║
║  Blockchain-Powered Crop Traceability & Farmer Payments ║
║                                                          ║
║  🚀 Server running on port ${PORT}                        ║
║  🌐 Environment: ${process.env.NODE_ENV || 'development'}                           ║
║  📊 API Docs: http://localhost:${PORT}/api/docs           ║
║  ❤️  Health Check: http://localhost:${PORT}/health        ║
║                                                          ║
╚══════════════════════════════════════════════════════════╝
      `);
    });
    
    // Graceful shutdown handling
    process.on('SIGTERM', () => {
      logger.info('SIGTERM received, shutting down gracefully');
      server.close(() => {
        logger.info('Process terminated');
        mongoose.connection.close();
      });
    });
    
    process.on('SIGINT', () => {
      logger.info('SIGINT received, shutting down gracefully');
      server.close(() => {
        logger.info('Process terminated');
        mongoose.connection.close();
      });
    });
    
    // Handle unhandled promise rejections
    process.on('unhandledRejection', (err) => {
      logger.error('Unhandled Promise Rejection:', err);
      server.close(() => {
        process.exit(1);
      });
    });
    
    // Handle uncaught exceptions
    process.on('uncaughtException', (err) => {
      logger.error('Uncaught Exception:', err);
      process.exit(1);
    });
    
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start the application
if (require.main === module) {
  startServer();
}

module.exports = app;