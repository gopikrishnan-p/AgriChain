const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

/**
 * User Schema - Represents farmers, buyers, and other platform participants
 */
const userSchema = new mongoose.Schema({
  // Basic Information
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  password: {
    type: String,
    required: true,
    minlength: 8,
    select: false // Don't include password in queries by default
  },
  firstName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50
  },
  lastName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50
  },
  phoneNumber: {
    type: String,
    required: true,
    trim: true,
    match: [/^\+?[\d\s-()]{10,15}$/, 'Please enter a valid phone number']
  },
  
  // User Role and Status
  role: {
    type: String,
    enum: ['farmer', 'buyer', 'certifier', 'admin'],
    required: true
  },
  status: {
    type: String,
    enum: ['active', 'pending', 'suspended', 'deactivated'],
    default: 'pending'
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  
  // Blockchain Information
  walletAddress: {
    type: String,
    unique: true,
    sparse: true, // Allows null values while maintaining uniqueness
    match: [/^[A-Z2-7]{58}$/, 'Invalid Algorand wallet address']
  },
  walletMnemonic: {
    type: String,
    select: false // Never include in queries for security
  },
  
  // Profile Information
  avatar: {
    type: String, // URL to profile image
    default: null
  },
  bio: {
    type: String,
    maxlength: 500
  },
  
  // Location Information
  address: {
    street: String,
    city: String,
    state: String,
    country: { type: String, default: 'India' },
    postalCode: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    }
  },
  
  // Farmer-specific fields
  farmerProfile: {
    farmName: String,
    farmSize: Number, // in acres
    farmingType: {
      type: String,
      enum: ['organic', 'conventional', 'sustainable', 'biodynamic']
    },
    mainCrops: [String],
    certifications: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Certification'
    }],
    experience: Number, // years of farming experience
    equipment: [String],
    irrigationMethod: String,
    soilType: String
  },
  
  // Buyer-specific fields
  buyerProfile: {
    companyName: String,
    businessType: {
      type: String,
      enum: ['retailer', 'wholesaler', 'processor', 'exporter', 'restaurant']
    },
    licenseNumber: String,
    preferredCrops: [String],
    minimumQuantity: Number,
    qualityRequirements: [String]
  },
  
  // Certifier-specific fields
  certifierProfile: {
    organizationName: String,
    licenseNumber: String,
    accreditedBy: String,
    certificationTypes: [String],
    validUntil: Date,
    reputation: {
      type: Number,
      min: 0,
      max: 100,
      default: 100
    }
  },
  
  // Verification and Security
  emailVerificationToken: String,
  emailVerificationExpires: Date,
  passwordResetToken: String,
  passwordResetExpires: Date,
  twoFactorSecret: String,
  twoFactorEnabled: {
    type: Boolean,
    default: false
  },
  
  // Activity Tracking
  lastLoginAt: Date,
  loginCount: {
    type: Number,
    default: 0
  },
  failedLoginAttempts: {
    type: Number,
    default: 0
  },
  lockUntil: Date,
  
  // Notifications and Preferences
  notificationPreferences: {
    email: {
      type: Boolean,
      default: true
    },
    sms: {
      type: Boolean,
      default: false
    },
    push: {
      type: Boolean,
      default: true
    }
  },
  language: {
    type: String,
    enum: ['en', 'hi', 'te', 'ta', 'kn', 'ml', 'bn', 'gu', 'mr', 'pa'],
    default: 'en'
  },
  timezone: {
    type: String,
    default: 'Asia/Kolkata'
  },
  
  // Reputation and Ratings
  rating: {
    average: {
      type: Number,
      min: 0,
      max: 5,
      default: 0
    },
    totalReviews: {
      type: Number,
      default: 0
    }
  },
  
  // Compliance and KYC
  kycStatus: {
    type: String,
    enum: ['pending', 'submitted', 'verified', 'rejected'],
    default: 'pending'
  },
  kycDocuments: [{
    type: {
      type: String,
      enum: ['aadhaar', 'pan', 'voter_id', 'passport', 'driving_license', 'bank_statement']
    },
    documentUrl: String,
    uploadedAt: Date,
    verifiedAt: Date,
    status: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending'
    }
  }],
  
  // Financial Information
  bankDetails: {
    accountNumber: String,
    ifscCode: String,
    bankName: String,
    accountHolderName: String,
    accountType: {
      type: String,
      enum: ['savings', 'current']
    }
  },
  
  // Statistics
  totalTransactions: {
    type: Number,
    default: 0
  },
  totalVolume: {
    type: Number,
    default: 0
  },
  totalValue: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for better query performance
userSchema.index({ email: 1 });
userSchema.index({ walletAddress: 1 });
userSchema.index({ role: 1 });
userSchema.index({ status: 1 });
userSchema.index({ 'address.coordinates': '2dsphere' });
userSchema.index({ createdAt: -1 });

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Virtual for account lock status
userSchema.virtual('isLocked').get(function() {
  return !!(this.lockUntil && this.lockUntil > Date.now());
});

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  // Only hash the password if it has been modified (or is new)
  if (!this.isModified('password')) return next();
  
  try {
    // Hash password with cost of 12
    const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12;
    this.password = await bcrypt.hash(this.password, saltRounds);
    next();
  } catch (error) {
    next(error);
  }
});

// Instance method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw error;
  }
};

// Instance method to increment failed login attempts
userSchema.methods.incLoginAttempts = function() {
  // If we have a previous lock that has expired, restart at 1
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({
      $unset: { lockUntil: 1 },
      $set: { failedLoginAttempts: 1 }
    });
  }
  
  const updates = { $inc: { failedLoginAttempts: 1 } };
  
  // If we have reached max attempts and it's not locked already, lock account
  const maxAttempts = 5;
  const lockTime = 2 * 60 * 60 * 1000; // 2 hours
  
  if (this.failedLoginAttempts + 1 >= maxAttempts && !this.isLocked) {
    updates.$set = { lockUntil: Date.now() + lockTime };
  }
  
  return this.updateOne(updates);
};

// Instance method to reset login attempts
userSchema.methods.resetLoginAttempts = function() {
  return this.updateOne({
    $unset: {
      failedLoginAttempts: 1,
      lockUntil: 1
    },
    $inc: { loginCount: 1 },
    $set: { lastLoginAt: Date.now() }
  });
};

// Instance method to generate wallet
userSchema.methods.generateWallet = function() {
  const algosdk = require('algosdk');
  const account = algosdk.generateAccount();
  
  this.walletAddress = account.addr;
  this.walletMnemonic = algosdk.secretKeyToMnemonic(account.sk);
  
  return {
    address: this.walletAddress,
    mnemonic: this.walletMnemonic
  };
};

// Static method to find by email
userSchema.statics.findByEmail = function(email) {
  return this.findOne({ email: email.toLowerCase() });
};

// Static method to find by wallet address
userSchema.statics.findByWallet = function(address) {
  return this.findOne({ walletAddress: address });
};

// Static method to get users by role
userSchema.statics.findByRole = function(role) {
  return this.find({ role, status: 'active' });
};

// Static method to search users
userSchema.statics.search = function(query, role = null) {
  const searchCriteria = {
    $or: [
      { firstName: { $regex: query, $options: 'i' } },
      { lastName: { $regex: query, $options: 'i' } },
      { email: { $regex: query, $options: 'i' } },
      { 'farmerProfile.farmName': { $regex: query, $options: 'i' } },
      { 'buyerProfile.companyName': { $regex: query, $options: 'i' } }
    ]
  };
  
  if (role) {
    searchCriteria.role = role;
  }
  
  return this.find(searchCriteria);
};

// Transform JSON output to exclude sensitive fields
userSchema.methods.toJSON = function() {
  const user = this.toObject();
  delete user.password;
  delete user.walletMnemonic;
  delete user.twoFactorSecret;
  delete user.passwordResetToken;
  delete user.emailVerificationToken;
  return user;
};

module.exports = mongoose.model('User', userSchema);