const mongoose = require('mongoose');
const logger = require('../utils/logger');

/**
 * Database Service - Handles MongoDB connections and operations
 * Provides centralized database management for the AgriChain platform
 */
class DatabaseService {
  constructor() {
    this.isConnected = false;
    this.connection = null;
    this.retryAttempts = 0;
    this.maxRetries = 5;
    this.retryDelay = 5000; // 5 seconds
  }

  /**
   * Connect to MongoDB database
   */
  async connect() {
    try {
      const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/agrichain';
      
      const options = {
        useNewUrlParser: true,
        useUnifiedTopology: true,
        maxPoolSize: 10, // Maintain up to 10 socket connections
        serverSelectionTimeoutMS: 5000, // Keep trying to send operations for 5 seconds
        socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
        bufferMaxEntries: 0, // Disable mongoose buffering
        bufferCommands: false, // Disable mongoose buffering
        maxIdleTimeMS: 30000, // Close connections after 30 seconds of inactivity
      };

      this.connection = await mongoose.connect(mongoUri, options);
      this.isConnected = true;
      this.retryAttempts = 0;

      logger.info(`✅ Connected to MongoDB: ${this.connection.connection.db.databaseName}`);
      
      // Setup connection event handlers
      this.setupEventHandlers();

      return this.connection;
    } catch (error) {
      this.isConnected = false;
      logger.error(`❌ MongoDB connection failed: ${error.message}`);
      
      // Retry connection
      if (this.retryAttempts < this.maxRetries) {
        this.retryAttempts++;
        logger.info(`🔄 Retrying connection (${this.retryAttempts}/${this.maxRetries}) in ${this.retryDelay / 1000} seconds...`);
        
        setTimeout(() => {
          this.connect();
        }, this.retryDelay);
      } else {
        logger.error('❌ Max connection retries exceeded');
        throw error;
      }
    }
  }

  /**
   * Setup database connection event handlers
   */
  setupEventHandlers() {
    mongoose.connection.on('connected', () => {
      logger.info('📡 Mongoose connected to MongoDB');
    });

    mongoose.connection.on('error', (error) => {
      logger.error('❌ Mongoose connection error:', error);
      this.isConnected = false;
    });

    mongoose.connection.on('disconnected', () => {
      logger.warn('⚠️ Mongoose disconnected from MongoDB');
      this.isConnected = false;
    });

    mongoose.connection.on('reconnected', () => {
      logger.info('🔄 Mongoose reconnected to MongoDB');
      this.isConnected = true;
    });

    // Handle application termination
    process.on('SIGINT', async () => {
      await this.disconnect();
      process.exit(0);
    });
  }

  /**
   * Disconnect from MongoDB database
   */
  async disconnect() {
    try {
      if (this.isConnected && mongoose.connection.readyState === 1) {
        await mongoose.connection.close();
        this.isConnected = false;
        logger.info('✅ MongoDB connection closed');
      }
    } catch (error) {
      logger.error('❌ Error closing MongoDB connection:', error);
      throw error;
    }
  }

  /**
   * Check database connection status
   */
  getConnectionStatus() {
    return {
      isConnected: this.isConnected,
      readyState: mongoose.connection.readyState,
      readyStateString: this.getReadyStateString(mongoose.connection.readyState),
      host: mongoose.connection.host,
      port: mongoose.connection.port,
      name: mongoose.connection.name
    };
  }

  /**
   * Get human-readable connection state
   */
  getReadyStateString(state) {
    const states = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting'
    };
    return states[state] || 'unknown';
  }

  /**
   * Health check for database
   */
  async healthCheck() {
    try {
      if (!this.isConnected) {
        return { status: 'unhealthy', message: 'Not connected to database' };
      }

      // Perform a simple ping to verify connection
      await mongoose.connection.db.admin().ping();
      
      return {
        status: 'healthy',
        message: 'Database connection is working',
        details: this.getConnectionStatus()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        message: `Database health check failed: ${error.message}`,
        error: error
      };
    }
  }

  /**
   * Get database statistics
   */
  async getStats() {
    try {
      if (!this.isConnected) {
        throw new Error('Database not connected');
      }

      const stats = await mongoose.connection.db.stats();
      const collections = await mongoose.connection.db.listCollections().toArray();
      
      return {
        database: stats.db,
        collections: collections.length,
        dataSize: stats.dataSize,
        storageSize: stats.storageSize,
        indexSize: stats.indexSize,
        objects: stats.objects,
        avgObjSize: stats.avgObjSize,
        collectionsInfo: collections.map(col => ({
          name: col.name,
          type: col.type
        }))
      };
    } catch (error) {
      logger.error('❌ Error getting database stats:', error);
      throw error;
    }
  }

  /**
   * Create database indexes for better performance
   */
  async createIndexes() {
    try {
      logger.info('📊 Creating database indexes...');

      // User indexes
      await mongoose.connection.collection('users').createIndex({ email: 1 }, { unique: true });
      await mongoose.connection.collection('users').createIndex({ walletAddress: 1 }, { unique: true });
      await mongoose.connection.collection('users').createIndex({ role: 1 });

      // Crop indexes
      await mongoose.connection.collection('crops').createIndex({ farmerId: 1 });
      await mongoose.connection.collection('crops').createIndex({ cropId: 1 }, { unique: true });
      await mongoose.connection.collection('crops').createIndex({ status: 1 });
      await mongoose.connection.collection('crops').createIndex({ qrCode: 1 }, { unique: true });
      await mongoose.connection.collection('crops').createIndex({ createdAt: -1 });

      // Payment indexes
      await mongoose.connection.collection('payments').createIndex({ paymentId: 1 }, { unique: true });
      await mongoose.connection.collection('payments').createIndex({ buyerId: 1 });
      await mongoose.connection.collection('payments').createIndex({ farmerId: 1 });
      await mongoose.connection.collection('payments').createIndex({ cropId: 1 });
      await mongoose.connection.collection('payments').createIndex({ status: 1 });

      // Certification indexes
      await mongoose.connection.collection('certifications').createIndex({ certificationId: 1 }, { unique: true });
      await mongoose.connection.collection('certifications').createIndex({ farmerId: 1 });
      await mongoose.connection.collection('certifications').createIndex({ issuerId: 1 });
      await mongoose.connection.collection('certifications').createIndex({ status: 1 });
      await mongoose.connection.collection('certifications').createIndex({ expiryDate: 1 });

      // Transaction indexes
      await mongoose.connection.collection('transactions').createIndex({ txId: 1 }, { unique: true });
      await mongoose.connection.collection('transactions').createIndex({ type: 1 });
      await mongoose.connection.collection('transactions').createIndex({ timestamp: -1 });

      // QR scan history indexes
      await mongoose.connection.collection('qrscans').createIndex({ qrCode: 1 });
      await mongoose.connection.collection('qrscans').createIndex({ timestamp: -1 });
      await mongoose.connection.collection('qrscans').createIndex({ location: '2dsphere' }); // For geospatial queries

      logger.info('✅ Database indexes created successfully');
    } catch (error) {
      logger.error('❌ Error creating database indexes:', error);
      throw error;
    }
  }

  /**
   * Backup database to file
   */
  async backup(outputPath) {
    try {
      logger.info('💾 Starting database backup...');
      
      const collections = await mongoose.connection.db.listCollections().toArray();
      const backup = {
        timestamp: new Date().toISOString(),
        database: mongoose.connection.name,
        collections: {}
      };

      for (const collection of collections) {
        const data = await mongoose.connection.collection(collection.name).find({}).toArray();
        backup.collections[collection.name] = data;
      }

      const fs = require('fs').promises;
      await fs.writeFile(outputPath, JSON.stringify(backup, null, 2));
      
      logger.info(`✅ Database backup completed: ${outputPath}`);
      return backup;
    } catch (error) {
      logger.error('❌ Database backup failed:', error);
      throw error;
    }
  }

  /**
   * Restore database from backup file
   */
  async restore(backupPath) {
    try {
      logger.info('📥 Starting database restore...');
      
      const fs = require('fs').promises;
      const backupData = JSON.parse(await fs.readFile(backupPath, 'utf-8'));

      for (const [collectionName, documents] of Object.entries(backupData.collections)) {
        if (documents.length > 0) {
          await mongoose.connection.collection(collectionName).deleteMany({});
          await mongoose.connection.collection(collectionName).insertMany(documents);
          logger.info(`✅ Restored collection: ${collectionName} (${documents.length} documents)`);
        }
      }

      logger.info('✅ Database restore completed');
    } catch (error) {
      logger.error('❌ Database restore failed:', error);
      throw error;
    }
  }

  /**
   * Clean up old data based on retention policies
   */
  async cleanup() {
    try {
      logger.info('🧹 Starting database cleanup...');
      
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

      // Clean up old QR scan records (older than 90 days)
      const qrCleanup = await mongoose.connection.collection('qrscans')
        .deleteMany({ timestamp: { $lt: ninetyDaysAgo } });
      
      // Clean up old session tokens (older than 30 days)
      const sessionCleanup = await mongoose.connection.collection('sessions')
        .deleteMany({ createdAt: { $lt: thirtyDaysAgo } });

      // Clean up expired certifications
      const certCleanup = await mongoose.connection.collection('certifications')
        .updateMany(
          { expiryDate: { $lt: new Date() }, status: 'active' },
          { $set: { status: 'expired' } }
        );

      logger.info(`✅ Database cleanup completed:
        - QR scans removed: ${qrCleanup.deletedCount}
        - Sessions removed: ${sessionCleanup.deletedCount}
        - Certifications expired: ${certCleanup.modifiedCount}`);
    } catch (error) {
      logger.error('❌ Database cleanup failed:', error);
      throw error;
    }
  }
}

module.exports = DatabaseService;