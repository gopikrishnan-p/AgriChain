const mongoose = require('mongoose');
const logger = require('../utils/logger');

/**
 * Mock Database Service - For testing without MongoDB
 */
class MockDatabaseService {
  constructor() {
    this.isConnected = true; // Pretend we're connected
    this.connection = null;
  }

  async connect() {
    try {
      logger.info('✅ Mock database connected (no MongoDB required for testing)');
      this.isConnected = true;
      return { connection: { db: { databaseName: 'agrichain-mock' } } };
    } catch (error) {
      this.isConnected = false;
      logger.error(`❌ Mock database connection failed: ${error.message}`);
      throw error;
    }
  }

  async disconnect() {
    this.isConnected = false;
    logger.info('✅ Mock database connection closed');
  }

  getConnectionStatus() {
    return {
      isConnected: this.isConnected,
      readyState: 1,
      readyStateString: 'connected',
      host: 'localhost',
      port: 27017,
      name: 'agrichain-mock'
    };
  }

  async healthCheck() {
    return {
      status: 'healthy',
      message: 'Mock database connection is working',
      details: this.getConnectionStatus()
    };
  }
}

module.exports = MockDatabaseService;