#!/usr/bin/env node

/**
 * AgriChain API Server Startup Script
 * Blockchain-Powered Crop Traceability & Farmer Payments
 */

require('dotenv').config();
const app = require('./src/app');
const logger = require('./src/utils/logger');

// Set default port
const port = process.env.PORT || 5000;

// Start server
const server = app.listen(port, () => {
  logger.info(`AgriChain API Server started on port ${port}`, {
    port,
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString()
  });
});

// Handle server errors
server.on('error', (error) => {
  if (error.syscall !== 'listen') {
    throw error;
  }

  const bind = typeof port === 'string'
    ? 'Pipe ' + port
    : 'Port ' + port;

  // Handle specific listen errors with friendly messages
  switch (error.code) {
    case 'EACCES':
      logger.error(`${bind} requires elevated privileges`);
      process.exit(1);
      break;
    case 'EADDRINUSE':
      logger.error(`${bind} is already in use`);
      process.exit(1);
      break;
    default:
      throw error;
  }
});

// Handle server listening
server.on('listening', () => {
  const addr = server.address();
  const bind = typeof addr === 'string'
    ? 'pipe ' + addr
    : 'port ' + addr.port;
  
  logger.info(`Server listening on ${bind}`);
});

module.exports = server;