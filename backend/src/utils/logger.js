const winston = require('winston');
const path = require('path');

// Define log levels and colors
const logLevels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4
};

const logColors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'blue'
};

// Add colors to winston
winston.addColors(logColors);

// Define log format
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.colorize({ all: true }),
  winston.format.printf(({ timestamp, level, message, stack }) => {
    return `${timestamp} ${level}: ${stack || message}`;
  })
);

// Define file format (without colors for file output)
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Create logs directory if it doesn't exist
const fs = require('fs');
const logsDir = path.join(__dirname, '../../../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Define transports
const transports = [
  // Console transport
  new winston.transports.Console({
    level: process.env.LOG_LEVEL || 'info',
    format: logFormat
  }),
  
  // File transport for all logs
  new winston.transports.File({
    filename: path.join(logsDir, 'agrichain.log'),
    level: 'debug',
    format: fileFormat,
    maxsize: 5242880, // 5MB
    maxFiles: 5
  }),
  
  // Separate file for error logs
  new winston.transports.File({
    filename: path.join(logsDir, 'error.log'),
    level: 'error',
    format: fileFormat,
    maxsize: 5242880, // 5MB
    maxFiles: 3
  })
];

// Create logger instance
const logger = winston.createLogger({
  levels: logLevels,
  transports: transports,
  exceptionHandlers: [
    new winston.transports.File({
      filename: path.join(logsDir, 'exceptions.log'),
      format: fileFormat
    })
  ],
  rejectionHandlers: [
    new winston.transports.File({
      filename: path.join(logsDir, 'rejections.log'),
      format: fileFormat
    })
  ],
  exitOnError: false
});

// Add custom methods for specific use cases
logger.blockchain = (message, data = {}) => {
  logger.info(`[BLOCKCHAIN] ${message}`, data);
};

logger.payment = (message, data = {}) => {
  logger.info(`[PAYMENT] ${message}`, data);
};

logger.crop = (message, data = {}) => {
  logger.info(`[CROP] ${message}`, data);
};

logger.auth = (message, data = {}) => {
  logger.info(`[AUTH] ${message}`, data);
};

logger.qr = (message, data = {}) => {
  logger.info(`[QR] ${message}`, data);
};

logger.api = (req, res, responseTime) => {
  const { method, url, ip } = req;
  const { statusCode } = res;
  const contentLength = res.get('Content-Length') || 0;
  
  const logMessage = `${method} ${url} ${statusCode} ${contentLength} - ${responseTime}ms - ${ip}`;
  
  if (statusCode >= 400) {
    logger.warn(`[API] ${logMessage}`);
  } else {
    logger.http(`[API] ${logMessage}`);
  }
};

logger.security = (event, details = {}) => {
  logger.warn(`[SECURITY] ${event}`, details);
};

logger.performance = (operation, duration, details = {}) => {
  logger.info(`[PERFORMANCE] ${operation} completed in ${duration}ms`, details);
};

// Export logger
module.exports = logger;