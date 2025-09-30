const mongoose = require('mongoose');

/**
 * Crop Schema - Represents agricultural crops in the supply chain
 */
const cropSchema = new mongoose.Schema({
  // Unique Identifiers
  cropId: {
    type: String,
    unique: true,
    required: true
  },
  qrCode: {
    type: String,
    unique: true,
    required: true
  },
  
  // Farmer Information
  farmerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  farmerAddress: {
    type: String,
    required: true // Algorand wallet address
  },
  
  // Crop Details
  cropType: {
    type: String,
    required: true,
    enum: [
      'rice', 'wheat', 'maize', 'barley', 'millet', 'sorghum',
      'tomato', 'onion', 'potato', 'carrot', 'cabbage', 'cauliflower', 'brinjal',
      'apple', 'mango', 'banana', 'orange', 'grapes', 'pomegranate',
      'cotton', 'sugarcane', 'tea', 'coffee', 'rubber', 'spices',
      'pulses', 'beans', 'peas', 'groundnut', 'sunflower', 'mustard'
    ]
  },
  variety: String,
  quantity: {
    type: Number,
    required: true,
    min: 0
  },
  unit: {
    type: String,
    enum: ['kg', 'quintal', 'ton', 'pieces', 'boxes', 'bags'],
    default: 'kg'
  },
  
  // Farming Information
  farmingMethod: {
    type: String,
    enum: ['organic', 'conventional', 'sustainable', 'biodynamic', 'natural'],
    required: true
  },
  seedType: {
    type: String,
    enum: ['hybrid', 'traditional', 'gmo', 'heirloom']
  },
  plantingDate: Date,
  harvestDate: Date,
  
  // Location and Environment
  farmLocation: {
    farmName: String,
    address: {
      village: String,
      district: String,
      state: String,
      pincode: String
    },
    coordinates: {
      latitude: Number,
      longitude: Number
    },
    area: Number, // Area cultivated in acres
    soilType: String,
    waterSource: String,
    irrigationType: String
  },
  
  // Supply Chain Status
  status: {
    type: String,
    enum: [
      'planted', 'growing', 'ready_for_harvest', 'harvested',
      'processed', 'packaged', 'quality_checked', 'shipped',
      'in_transit', 'delivered', 'sold', 'cancelled'
    ],
    default: 'planted'
  },
  currentOwner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  currentLocation: {
    type: String,
    default: function() {
      return this.farmLocation?.address?.village || 'Farm';
    }
  },
  
  // Pricing Information
  expectedPrice: {
    amount: Number,
    currency: { type: String, default: 'INR' }
  },
  currentPrice: {
    amount: Number,
    currency: { type: String, default: 'INR' }
  },
  priceHistory: [{
    price: Number,
    date: Date,
    reason: String
  }],
  
  // Quality and Certifications
  qualityGrade: {
    type: String,
    enum: ['A+', 'A', 'B+', 'B', 'C'],
    default: 'B'
  },
  qualityTests: [{
    testType: String,
    result: String,
    testedBy: String,
    testDate: Date,
    certificateUrl: String
  }],
  certifications: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Certification'
  }],
  isOrganic: {
    type: Boolean,
    default: false
  },
  
  // Images and Documentation
  images: [{
    url: String,
    caption: String,
    uploadedAt: { type: Date, default: Date.now },
    stage: {
      type: String,
      enum: ['planting', 'growing', 'harvest', 'processed', 'packaged']
    }
  }],
  documents: [{
    type: String,
    url: String,
    uploadedAt: { type: Date, default: Date.now }
  }],
  
  // Supply Chain History
  supplyChainHistory: [{
    stage: {
      type: String,
      enum: [
        'planted', 'growing', 'harvested', 'processed', 'packaged',
        'quality_checked', 'shipped', 'in_transit', 'delivered', 'sold'
      ]
    },
    timestamp: { type: Date, default: Date.now },
    location: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    description: String,
    transactionId: String, // Blockchain transaction ID
    images: [String],
    documents: [String]
  }],
  
  // Blockchain Integration
  blockchainData: {
    cropTrackingTxId: String,
    lastUpdateTxId: String,
    contractAppId: Number
  },
  
  // Environmental Data
  environmentalData: {
    weather: [{
      date: Date,
      temperature: { min: Number, max: Number },
      humidity: Number,
      rainfall: Number,
      windSpeed: Number
    }],
    soilHealth: {
      ph: Number,
      organicMatter: Number,
      nitrogen: Number,
      phosphorus: Number,
      potassium: Number,
      lastTested: Date
    },
    waterUsage: {
      total: Number, // in liters
      source: String,
      efficiency: Number
    },
    carbonFootprint: {
      emissions: Number,
      offset: Number,
      calculatedAt: Date
    }
  },
  
  // Input Usage
  inputs: {
    seeds: {
      variety: String,
      quantity: Number,
      source: String,
      cost: Number
    },
    fertilizers: [{
      type: String,
      name: String,
      quantity: Number,
      applicationDate: Date,
      cost: Number,
      isOrganic: Boolean
    }],
    pesticides: [{
      type: String,
      name: String,
      quantity: Number,
      applicationDate: Date,
      cost: Number,
      isOrganic: Boolean
    }],
    labor: [{
      activity: String,
      hours: Number,
      cost: Number,
      date: Date
    }],
    equipment: [{
      type: String,
      usageHours: Number,
      fuelCost: Number,
      date: Date
    }]
  },
  
  // Market Information
  marketData: {
    demandLevel: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium'
    },
    competitorPrice: Number,
    marketTrends: [String],
    targetMarkets: [String],
    seasonality: String
  },
  
  // Purchase and Sale
  purchaseOffers: [{
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    quantity: Number,
    pricePerUnit: Number,
    totalAmount: Number,
    conditions: String,
    offerDate: { type: Date, default: Date.now },
    validUntil: Date,
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'expired', 'cancelled'],
      default: 'pending'
    }
  }],
  soldTo: {
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    quantity: Number,
    pricePerUnit: Number,
    totalAmount: Number,
    saleDate: Date,
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment'
    }
  },
  
  // Notifications and Alerts
  alerts: [{
    type: {
      type: String,
      enum: ['weather', 'pest', 'disease', 'market', 'harvest', 'quality']
    },
    message: String,
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium'
    },
    createdAt: { type: Date, default: Date.now },
    acknowledged: { type: Boolean, default: false }
  }],
  
  // Analytics and Insights
  analytics: {
    viewCount: { type: Number, default: 0 },
    qrScanCount: { type: Number, default: 0 },
    inquiryCount: { type: Number, default: 0 },
    lastViewed: Date,
    popularityScore: { type: Number, default: 0 }
  },
  
  // Compliance and Regulations
  compliance: {
    foodSafetyStandards: [String],
    exportRequirements: [String],
    traceabilityCompliant: { type: Boolean, default: true },
    regulatoryApprovals: [String]
  },
  
  // Additional Metadata
  tags: [String],
  notes: String,
  isActive: { type: Boolean, default: true },
  isPublic: { type: Boolean, default: true }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
cropSchema.index({ cropId: 1 });
cropSchema.index({ qrCode: 1 });
cropSchema.index({ farmerId: 1 });
cropSchema.index({ cropType: 1 });
cropSchema.index({ status: 1 });
cropSchema.index({ 'farmLocation.coordinates': '2dsphere' });
cropSchema.index({ createdAt: -1 });
cropSchema.index({ harvestDate: 1 });
cropSchema.index({ isOrganic: 1 });
cropSchema.index({ 'currentPrice.amount': 1 });

// Virtual for crop age (days since planting)
cropSchema.virtual('cropAge').get(function() {
  if (this.plantingDate) {
    const now = new Date();
    const diffTime = Math.abs(now - this.plantingDate);
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
  return null;
});

// Virtual for harvest readiness
cropSchema.virtual('isReadyForHarvest').get(function() {
  return this.status === 'ready_for_harvest' || 
         (this.harvestDate && new Date() >= this.harvestDate);
});

// Virtual for total value
cropSchema.virtual('totalValue').get(function() {
  if (this.currentPrice && this.currentPrice.amount && this.quantity) {
    return this.currentPrice.amount * this.quantity;
  }
  return 0;
});

// Pre-save middleware to generate crop ID if not provided
cropSchema.pre('save', function(next) {
  if (!this.cropId) {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    this.cropId = `CROP${timestamp}${random}`;
  }
  next();
});

// Instance method to update status
cropSchema.methods.updateStatus = function(newStatus, location, performedBy, description) {
  this.status = newStatus;
  this.currentLocation = location || this.currentLocation;
  
  // Add to supply chain history
  this.supplyChainHistory.push({
    stage: newStatus,
    location: location,
    performedBy: performedBy,
    description: description,
    timestamp: new Date()
  });
  
  return this.save();
};

// Instance method to add supply chain event
cropSchema.methods.addSupplyChainEvent = function(eventData) {
  this.supplyChainHistory.push({
    ...eventData,
    timestamp: eventData.timestamp || new Date()
  });
  return this.save();
};

// Instance method to increment view count
cropSchema.methods.incrementViewCount = function() {
  this.analytics.viewCount += 1;
  this.analytics.lastViewed = new Date();
  return this.save();
};

// Instance method to increment QR scan count
cropSchema.methods.incrementQRScanCount = function() {
  this.analytics.qrScanCount += 1;
  return this.save();
};

// Static method to find crops by farmer
cropSchema.statics.findByFarmer = function(farmerId) {
  return this.find({ farmerId, isActive: true });
};

// Static method to find crops by type
cropSchema.statics.findByCropType = function(cropType) {
  return this.find({ cropType, isActive: true, isPublic: true });
};

// Static method to find crops by location
cropSchema.statics.findByLocation = function(coordinates, maxDistance = 50) {
  return this.find({
    'farmLocation.coordinates': {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: coordinates
        },
        $maxDistance: maxDistance * 1000 // Convert km to meters
      }
    },
    isActive: true,
    isPublic: true
  });
};

// Static method to find available crops for purchase
cropSchema.statics.findAvailableForPurchase = function() {
  return this.find({
    status: { $in: ['harvested', 'processed', 'packaged', 'quality_checked'] },
    isActive: true,
    isPublic: true,
    'soldTo.buyerId': { $exists: false }
  });
};

// Static method to search crops
cropSchema.statics.search = function(query) {
  return this.find({
    $or: [
      { cropType: { $regex: query, $options: 'i' } },
      { variety: { $regex: query, $options: 'i' } },
      { 'farmLocation.farmName': { $regex: query, $options: 'i' } },
      { 'farmLocation.address.district': { $regex: query, $options: 'i' } },
      { 'farmLocation.address.state': { $regex: query, $options: 'i' } },
      { tags: { $in: [new RegExp(query, 'i')] } }
    ],
    isActive: true,
    isPublic: true
  });
};

// Static method to get crop statistics
cropSchema.statics.getStats = function() {
  return this.aggregate([
    {
      $group: {
        _id: null,
        totalCrops: { $sum: 1 },
        totalQuantity: { $sum: '$quantity' },
        averagePrice: { $avg: '$currentPrice.amount' },
        organicCount: { $sum: { $cond: ['$isOrganic', 1, 0] } },
        cropTypes: { $addToSet: '$cropType' },
        statusCounts: {
          $push: {
            status: '$status',
            count: 1
          }
        }
      }
    }
  ]);
};

module.exports = mongoose.model('Crop', cropSchema);