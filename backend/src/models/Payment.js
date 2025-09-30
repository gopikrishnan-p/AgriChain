const mongoose = require('mongoose');

/**
 * Payment Schema - Represents payment transactions between buyers and farmers
 */
const paymentSchema = new mongoose.Schema({
  // Unique Identifiers
  paymentId: {
    type: String,
    unique: true,
    required: true
  },
  
  // Parties Involved
  buyerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  farmerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  cropId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Crop',
    required: true
  },
  
  // Payment Details
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    default: 'INR',
    enum: ['INR', 'USD', 'ALGO']
  },
  quantity: {
    type: Number,
    required: true,
    min: 0
  },
  pricePerUnit: {
    type: Number,
    required: true,
    min: 0
  },
  
  // Payment Status
  status: {
    type: String,
    enum: [
      'created', 'funded', 'in_escrow', 'pending_delivery',
      'delivered', 'released', 'completed', 'disputed',
      'resolved', 'refunded', 'cancelled', 'failed'
    ],
    default: 'created'
  },
  
  // Payment Terms and Conditions
  terms: {
    deliveryDeadline: Date,
    qualityRequirements: [String],
    deliveryLocation: String,
    penalties: [{
      condition: String,
      penaltyAmount: Number,
      penaltyPercentage: Number
    }],
    bonuses: [{
      condition: String,
      bonusAmount: Number,
      bonusPercentage: Number
    }]
  },
  
  // Blockchain Integration
  blockchainData: {
    contractAppId: Number,
    escrowAddress: String,
    createTxId: String,
    fundTxId: String,
    releaseTxId: String,
    refundTxId: String
  },
  
  // Escrow Information
  escrow: {
    amount: Number,
    fundedAt: Date,
    releaseConditions: [String],
    autoReleaseDate: Date,
    isAutoRelease: { type: Boolean, default: true }
  },
  
  // Delivery Confirmation
  delivery: {
    scheduledDate: Date,
    actualDate: Date,
    location: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    },
    confirmedByBuyer: { type: Boolean, default: false },
    confirmedByFarmer: { type: Boolean, default: false },
    buyerSignature: String,
    farmerSignature: String,
    deliveryImages: [String],
    qualityReport: {
      grade: String,
      notes: String,
      inspector: String,
      inspectionDate: Date,
      certificateUrl: String
    }
  },
  
  // Dispute Management
  dispute: {
    isDisputed: { type: Boolean, default: false },
    raisedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    reason: String,
    description: String,
    evidence: [String], // URLs to evidence files
    raisedAt: Date,
    status: {
      type: String,
      enum: ['pending', 'under_review', 'resolved', 'escalated'],
      default: 'pending'
    },
    arbiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    resolution: String,
    resolvedAt: Date
  },
  
  // Payment History and Events
  history: [{
    event: {
      type: String,
      enum: [
        'created', 'funded', 'delivery_scheduled', 'in_transit',
        'delivered', 'confirmed', 'released', 'disputed',
        'resolved', 'refunded', 'cancelled'
      ]
    },
    timestamp: { type: Date, default: Date.now },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    description: String,
    transactionId: String,
    metadata: mongoose.Schema.Types.Mixed
  }],
  
  // Financial Breakdown
  breakdown: {
    baseAmount: Number,
    taxes: [{
      type: String,
      rate: Number,
      amount: Number
    }],
    fees: [{
      type: String,
      amount: Number,
      description: String
    }],
    penalties: [{
      reason: String,
      amount: Number,
      appliedAt: Date
    }],
    bonuses: [{
      reason: String,
      amount: Number,
      appliedAt: Date
    }],
    finalAmount: Number
  },
  
  // Notifications
  notifications: {
    buyerNotified: { type: Boolean, default: false },
    farmerNotified: { type: Boolean, default: false },
    remindersSent: { type: Number, default: 0 },
    lastReminderSent: Date
  },
  
  // Quality Assurance
  qualityCheck: {
    required: { type: Boolean, default: false },
    completed: { type: Boolean, default: false },
    inspector: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    checkDate: Date,
    results: {
      grade: String,
      passed: Boolean,
      issues: [String],
      recommendations: [String]
    },
    certificateUrl: String
  },
  
  // Insurance and Risk Management
  insurance: {
    isInsured: { type: Boolean, default: false },
    provider: String,
    policyNumber: String,
    coverage: Number,
    premium: Number,
    claimable: { type: Boolean, default: false }
  },
  
  // Compliance and Auditing
  compliance: {
    taxCompliant: { type: Boolean, default: true },
    regulatoryApprovals: [String],
    auditTrail: [{
      action: String,
      performedBy: String,
      timestamp: Date,
      ipAddress: String,
      userAgent: String
    }]
  },
  
  // Analytics
  metrics: {
    processingTime: Number, // Time from creation to completion in hours
    disputeResolutionTime: Number, // Time to resolve disputes in hours
    satisfactionScore: {
      buyer: Number,
      farmer: Number
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
paymentSchema.index({ paymentId: 1 });
paymentSchema.index({ buyerId: 1 });
paymentSchema.index({ farmerId: 1 });
paymentSchema.index({ cropId: 1 });
paymentSchema.index({ status: 1 });
paymentSchema.index({ 'delivery.scheduledDate': 1 });
paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ 'blockchainData.contractAppId': 1 });

// Virtual for total processing time
paymentSchema.virtual('totalProcessingTime').get(function() {
  if (this.status === 'completed' && this.createdAt) {
    const completionEvent = this.history.find(h => h.event === 'released');
    if (completionEvent) {
      return Math.round((completionEvent.timestamp - this.createdAt) / (1000 * 60 * 60)); // Hours
    }
  }
  return null;
});

// Virtual for payment progress percentage
paymentSchema.virtual('progressPercentage').get(function() {
  const statusProgress = {
    'created': 10,
    'funded': 25,
    'in_escrow': 40,
    'pending_delivery': 60,
    'delivered': 80,
    'released': 90,
    'completed': 100,
    'cancelled': 0,
    'failed': 0,
    'refunded': 100
  };
  return statusProgress[this.status] || 0;
});

// Virtual for is overdue
paymentSchema.virtual('isOverdue').get(function() {
  if (this.terms?.deliveryDeadline && this.status !== 'completed') {
    return new Date() > this.terms.deliveryDeadline;
  }
  return false;
});

// Pre-save middleware to generate payment ID
paymentSchema.pre('save', function(next) {
  if (!this.paymentId) {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    this.paymentId = `PAY${timestamp}${random}`;
  }
  next();
});

// Instance method to update status and add to history
paymentSchema.methods.updateStatus = function(newStatus, performedBy, description, metadata) {
  const oldStatus = this.status;
  this.status = newStatus;
  
  // Add to history
  this.history.push({
    event: newStatus,
    performedBy: performedBy,
    description: description || `Status updated from ${oldStatus} to ${newStatus}`,
    metadata: metadata
  });
  
  return this.save();
};

// Instance method to add history event
paymentSchema.methods.addHistoryEvent = function(event, performedBy, description, metadata) {
  this.history.push({
    event: event,
    performedBy: performedBy,
    description: description,
    metadata: metadata
  });
  
  return this.save();
};

// Instance method to raise dispute
paymentSchema.methods.raiseDispute = function(raisedBy, reason, description, evidence) {
  this.dispute = {
    isDisputed: true,
    raisedBy: raisedBy,
    reason: reason,
    description: description,
    evidence: evidence || [],
    raisedAt: new Date(),
    status: 'pending'
  };
  
  this.status = 'disputed';
  
  return this.addHistoryEvent('disputed', raisedBy, `Dispute raised: ${reason}`);
};

// Instance method to resolve dispute
paymentSchema.methods.resolveDispute = function(arbiter, resolution, newStatus) {
  this.dispute.status = 'resolved';
  this.dispute.arbiter = arbiter;
  this.dispute.resolution = resolution;
  this.dispute.resolvedAt = new Date();
  
  if (newStatus) {
    this.status = newStatus;
  }
  
  return this.addHistoryEvent('resolved', arbiter, `Dispute resolved: ${resolution}`);
};

// Instance method to calculate final amount with fees and penalties
paymentSchema.methods.calculateFinalAmount = function() {
  let final = this.amount;
  
  // Add taxes
  if (this.breakdown?.taxes) {
    this.breakdown.taxes.forEach(tax => {
      final += tax.amount;
    });
  }
  
  // Add fees
  if (this.breakdown?.fees) {
    this.breakdown.fees.forEach(fee => {
      final += fee.amount;
    });
  }
  
  // Subtract penalties
  if (this.breakdown?.penalties) {
    this.breakdown.penalties.forEach(penalty => {
      final -= penalty.amount;
    });
  }
  
  // Add bonuses
  if (this.breakdown?.bonuses) {
    this.breakdown.bonuses.forEach(bonus => {
      final += bonus.amount;
    });
  }
  
  this.breakdown = this.breakdown || {};
  this.breakdown.finalAmount = Math.max(0, final); // Ensure non-negative
  
  return this.breakdown.finalAmount;
};

// Static method to find payments by user
paymentSchema.statics.findByUser = function(userId, role) {
  const query = role === 'farmer' ? { farmerId: userId } : { buyerId: userId };
  return this.find(query).populate('cropId').populate('buyerId farmerId', 'firstName lastName email');
};

// Static method to find payments by status
paymentSchema.statics.findByStatus = function(status) {
  return this.find({ status }).populate('cropId buyerId farmerId');
};

// Static method to find overdue payments
paymentSchema.statics.findOverdue = function() {
  return this.find({
    'terms.deliveryDeadline': { $lt: new Date() },
    status: { $nin: ['completed', 'cancelled', 'refunded'] }
  });
};

// Static method to find disputed payments
paymentSchema.statics.findDisputed = function() {
  return this.find({ 'dispute.isDisputed': true });
};

// Static method to get payment statistics
paymentSchema.statics.getStats = function(dateRange) {
  const matchQuery = {};
  if (dateRange?.start && dateRange?.end) {
    matchQuery.createdAt = {
      $gte: new Date(dateRange.start),
      $lte: new Date(dateRange.end)
    };
  }
  
  return this.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: null,
        totalPayments: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
        averageAmount: { $avg: '$amount' },
        completedPayments: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
        },
        disputedPayments: {
          $sum: { $cond: ['$dispute.isDisputed', 1, 0] }
        },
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

module.exports = mongoose.model('Payment', paymentSchema);