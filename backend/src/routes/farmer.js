const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const mongoose = require('mongoose');

const Crop = require('../models/Crop');
const User = require('../models/User');
const Payment = require('../models/Payment');
const { ErrorHandler, asyncHandler, createResponse } = require('../middleware/errorHandler');
const AuthMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');
const AlgorandService = require('../services/algorandService');

/**
 * @route   POST /api/v1/farmer/crops
 * @desc    Register a new crop on the blockchain
 * @access  Private (Farmer only)
 */
router.post('/crops', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['farmer']),
  
  // Validation middleware
  body('cropName').trim().notEmpty().withMessage('Crop name is required'),
  body('variety').trim().notEmpty().withMessage('Crop variety is required'),
  body('plantingDate').isISO8601().withMessage('Valid planting date is required'),
  body('expectedHarvest').isISO8601().withMessage('Valid expected harvest date is required'),
  body('farmLocation.coordinates').isArray({ min: 2, max: 2 }).withMessage('Farm coordinates must be [longitude, latitude]'),
  body('farmLocation.address').trim().notEmpty().withMessage('Farm address is required'),
  body('cultivatedArea').isFloat({ min: 0.1 }).withMessage('Cultivated area must be at least 0.1 acres'),
  body('expectedYield').isFloat({ min: 0 }).withMessage('Expected yield must be a positive number'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const farmer = req.user;
    const cropData = req.body;
    
    // Verify farmer profile completeness
    if (!farmer.farmerProfile || !farmer.isKYCVerified) {
      return createResponse.error(res, 'Please complete your farmer profile and KYC verification', 400, 'PROFILE_INCOMPLETE');
    }
    
    // Generate unique crop ID
    const cropId = `CROP_${farmer._id}_${Date.now()}`;
    
    try {
      // Register crop on Algorand blockchain
      const algorandService = new AlgorandService();
      const blockchainTxId = await algorandService.registerCrop({
        cropId,
        farmerId: farmer._id.toString(),
        cropName: cropData.cropName,
        variety: cropData.variety,
        plantingDate: new Date(cropData.plantingDate).getTime(),
        expectedHarvest: new Date(cropData.expectedHarvest).getTime(),
        farmLocation: cropData.farmLocation.coordinates,
        cultivatedArea: cropData.cultivatedArea,
        expectedYield: cropData.expectedYield
      });
      
      // Create crop record in MongoDB
      const crop = new Crop({
        cropId,
        farmer: farmer._id,
        cropName: cropData.cropName,
        variety: cropData.variety,
        plantingDate: cropData.plantingDate,
        expectedHarvest: cropData.expectedHarvest,
        farmLocation: {
          type: 'Point',
          coordinates: cropData.farmLocation.coordinates,
          address: cropData.farmLocation.address
        },
        cultivatedArea: cropData.cultivatedArea,
        expectedYield: cropData.expectedYield,
        currentStage: 'planted',
        blockchainTxId,
        supplyChain: [{
          stage: 'planted',
          timestamp: new Date(),
          location: cropData.farmLocation,
          handler: farmer._id,
          txId: blockchainTxId,
          notes: 'Initial crop registration and planting'
        }]
      });
      
      // Add optional data if provided
      if (cropData.irrigationMethod) crop.cultivationData.irrigationMethod = cropData.irrigationMethod;
      if (cropData.seedType) crop.cultivationData.seedType = cropData.seedType;
      if (cropData.fertilizers) crop.cultivationData.fertilizers = cropData.fertilizers;
      if (cropData.pesticides) crop.cultivationData.pesticides = cropData.pesticides;
      if (cropData.soilType) crop.cultivationData.soilType = cropData.soilType;
      if (cropData.weatherConditions) crop.cultivationData.weatherConditions = cropData.weatherConditions;
      
      await crop.save();
      
      logger.crop(`New crop registered successfully`, {
        cropId,
        farmerId: farmer._id,
        cropName: cropData.cropName,
        blockchainTxId,
        cultivatedArea: cropData.cultivatedArea
      });
      
      createResponse.success(res, 'Crop registered successfully on blockchain', {
        crop: {
          id: crop._id,
          cropId: crop.cropId,
          cropName: crop.cropName,
          variety: crop.variety,
          currentStage: crop.currentStage,
          blockchainTxId: crop.blockchainTxId,
          qrCode: crop.qrCode
        }
      }, 201);
      
    } catch (blockchainError) {
      logger.error('Blockchain crop registration failed:', blockchainError);
      return createResponse.error(res, 'Failed to register crop on blockchain', 500, 'BLOCKCHAIN_ERROR');
    }
  })
]);

/**
 * @route   GET /api/v1/farmer/crops
 * @desc    Get all crops for the authenticated farmer
 * @access  Private (Farmer only)
 */
router.get('/crops', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['farmer']),
  
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 10, stage, status, search } = req.query;
    
    // Build query
    const query = { farmer: req.user._id };
    
    if (stage) {
      query.currentStage = stage;
    }
    
    if (status) {
      query.status = status;
    }
    
    if (search) {
      query.$or = [
        { cropName: { $regex: search, $options: 'i' } },
        { variety: { $regex: search, $options: 'i' } },
        { cropId: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Execute query with pagination
    const crops = await Crop.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .populate('certifications.certification', 'name type issuer')
      .exec();
    
    const total = await Crop.countDocuments(query);
    
    createResponse.success(res, 'Crops retrieved successfully', {
      crops,
      pagination: {
        current: page,
        pages: Math.ceil(total / limit),
        total,
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      }
    });
  })
]);

/**
 * @route   GET /api/v1/farmer/crops/:cropId
 * @desc    Get detailed information about a specific crop
 * @access  Private (Farmer only - own crops)
 */
router.get('/crops/:cropId', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['farmer']),
  
  asyncHandler(async (req, res) => {
    const { cropId } = req.params;
    
    const crop = await Crop.findOne({ 
      cropId, 
      farmer: req.user._id 
    })
    .populate('farmer', 'firstName lastName email farmerProfile')
    .populate('certifications.certification')
    .populate('supplyChain.handler', 'firstName lastName email')
    .exec();
    
    if (!crop) {
      return createResponse.error(res, 'Crop not found', 404, 'CROP_NOT_FOUND');
    }
    
    createResponse.success(res, 'Crop details retrieved successfully', {
      crop
    });
  })
]);

/**
 * @route   PUT /api/v1/farmer/crops/:cropId/stage
 * @desc    Update crop stage in supply chain
 * @access  Private (Farmer only)
 */
router.put('/crops/:cropId/stage', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['farmer']),
  
  body('stage').isIn(['planted', 'growing', 'ready_to_harvest', 'harvested', 'processed', 'packed', 'shipped', 'delivered'])
    .withMessage('Invalid crop stage'),
  body('notes').optional().trim().isLength({ max: 500 }).withMessage('Notes must be less than 500 characters'),
  body('location.coordinates').optional().isArray({ min: 2, max: 2 }).withMessage('Location coordinates must be [longitude, latitude]'),
  body('qualityData').optional().isObject().withMessage('Quality data must be an object'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { cropId } = req.params;
    const { stage, notes, location, qualityData } = req.body;
    
    const crop = await Crop.findOne({ cropId, farmer: req.user._id });
    
    if (!crop) {
      return createResponse.error(res, 'Crop not found', 404, 'CROP_NOT_FOUND');
    }
    
    // Validate stage progression
    const stageOrder = ['planted', 'growing', 'ready_to_harvest', 'harvested', 'processed', 'packed', 'shipped', 'delivered'];
    const currentStageIndex = stageOrder.indexOf(crop.currentStage);
    const newStageIndex = stageOrder.indexOf(stage);
    
    if (newStageIndex < currentStageIndex) {
      return createResponse.error(res, 'Cannot move to a previous stage', 400, 'INVALID_STAGE_PROGRESSION');
    }
    
    try {
      // Update stage on blockchain
      const algorandService = new AlgorandService();
      const blockchainTxId = await algorandService.updateCropStage({
        cropId,
        stage,
        timestamp: Date.now(),
        handler: req.user._id.toString(),
        location: location?.coordinates,
        notes
      });
      
      // Update crop in database
      crop.currentStage = stage;
      
      // Add to supply chain
      const supplyChainEntry = {
        stage,
        timestamp: new Date(),
        handler: req.user._id,
        txId: blockchainTxId,
        notes: notes || `Crop stage updated to ${stage}`
      };
      
      if (location) {
        supplyChainEntry.location = {
          type: 'Point',
          coordinates: location.coordinates,
          address: location.address
        };
      }
      
      crop.supplyChain.push(supplyChainEntry);
      
      // Update quality data if provided
      if (qualityData) {
        crop.qualityAssurance = {
          ...crop.qualityAssurance,
          ...qualityData,
          lastUpdated: new Date()
        };
      }
      
      // Update harvest date if stage is harvested
      if (stage === 'harvested') {
        crop.harvestDate = new Date();
      }
      
      await crop.save();
      
      logger.crop(`Crop stage updated`, {
        cropId,
        farmerId: req.user._id,
        oldStage: stageOrder[currentStageIndex],
        newStage: stage,
        blockchainTxId
      });
      
      createResponse.success(res, 'Crop stage updated successfully', {
        crop: {
          id: crop._id,
          cropId: crop.cropId,
          currentStage: crop.currentStage,
          blockchainTxId,
          supplyChainEntry
        }
      });
      
    } catch (blockchainError) {
      logger.error('Blockchain stage update failed:', blockchainError);
      return createResponse.error(res, 'Failed to update crop stage on blockchain', 500, 'BLOCKCHAIN_ERROR');
    }
  })
]);

/**
 * @route   POST /api/v1/farmer/crops/:cropId/quality
 * @desc    Add quality assurance data to crop
 * @access  Private (Farmer only)
 */
router.post('/crops/:cropId/quality', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['farmer']),
  
  body('testType').notEmpty().withMessage('Test type is required'),
  body('testResults').isObject().withMessage('Test results must be an object'),
  body('testDate').optional().isISO8601().withMessage('Valid test date is required'),
  body('certificationBody').optional().trim().isLength({ min: 2 }).withMessage('Certification body name required'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { cropId } = req.params;
    const { testType, testResults, testDate, certificationBody, notes } = req.body;
    
    const crop = await Crop.findOne({ cropId, farmer: req.user._id });
    
    if (!crop) {
      return createResponse.error(res, 'Crop not found', 404, 'CROP_NOT_FOUND');
    }
    
    // Add quality test result
    const qualityTest = {
      testType,
      testResults,
      testDate: testDate ? new Date(testDate) : new Date(),
      certificationBody,
      notes
    };
    
    if (!crop.qualityAssurance.testResults) {
      crop.qualityAssurance.testResults = [];
    }
    
    crop.qualityAssurance.testResults.push(qualityTest);
    crop.qualityAssurance.lastUpdated = new Date();
    
    await crop.save();
    
    logger.crop(`Quality data added to crop`, {
      cropId,
      farmerId: req.user._id,
      testType,
      certificationBody
    });
    
    createResponse.success(res, 'Quality data added successfully', {
      qualityTest,
      cropId: crop.cropId
    });
  })
]);

/**
 * @route   GET /api/v1/farmer/dashboard
 * @desc    Get farmer dashboard statistics
 * @access  Private (Farmer only)
 */
router.get('/dashboard', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['farmer']),
  
  asyncHandler(async (req, res) => {
    const farmerId = req.user._id;
    
    // Get crop statistics
    const cropStats = await Crop.aggregate([
      { $match: { farmer: new mongoose.Types.ObjectId(farmerId) } },
      {
        $group: {
          _id: '$currentStage',
          count: { $sum: 1 },
          totalArea: { $sum: '$cultivatedArea' },
          expectedYield: { $sum: '$expectedYield' }
        }
      }
    ]);
    
    // Get payment statistics
    const paymentStats = await Payment.aggregate([
      { $match: { farmer: new mongoose.Types.ObjectId(farmerId) } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' }
        }
      }
    ]);
    
    // Get recent activities
    const recentCrops = await Crop.find({ farmer: farmerId })
      .sort({ updatedAt: -1 })
      .limit(5)
      .select('cropId cropName currentStage updatedAt')
      .exec();
    
    const recentPayments = await Payment.find({ farmer: farmerId })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('buyer', 'firstName lastName')
      .select('amount status createdAt buyer')
      .exec();
    
    // Calculate totals
    const totalCrops = await Crop.countDocuments({ farmer: farmerId });
    const totalArea = await Crop.aggregate([
      { $match: { farmer: new mongoose.Types.ObjectId(farmerId) } },
      { $group: { _id: null, total: { $sum: '$cultivatedArea' } } }
    ]);
    
    createResponse.success(res, 'Dashboard data retrieved successfully', {
      statistics: {
        totalCrops,
        totalArea: totalArea[0]?.total || 0,
        cropsByStage: cropStats,
        paymentsByStatus: paymentStats
      },
      recentActivity: {
        crops: recentCrops,
        payments: recentPayments
      }
    });
  })
]);

/**
 * @route   PUT /api/v1/farmer/profile
 * @desc    Update farmer profile
 * @access  Private (Farmer only)
 */
router.put('/profile', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['farmer']),
  
  body('farmerProfile.farmName').optional().trim().isLength({ min: 2 }).withMessage('Farm name must be at least 2 characters'),
  body('farmerProfile.farmSize').optional().isFloat({ min: 0 }).withMessage('Farm size must be a positive number'),
  body('farmerProfile.farmingExperience').optional().isInt({ min: 0 }).withMessage('Farming experience must be a non-negative integer'),
  body('farmerProfile.cropsGrown').optional().isArray().withMessage('Crops grown must be an array'),
  body('farmerProfile.farmingMethods').optional().isArray().withMessage('Farming methods must be an array'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const updateData = req.body;
    const farmer = await User.findById(req.user._id);
    
    // Update profile fields
    if (updateData.farmerProfile) {
      farmer.farmerProfile = { ...farmer.farmerProfile, ...updateData.farmerProfile };
    }
    
    if (updateData.address) {
      farmer.address = updateData.address;
    }
    
    await farmer.save();
    
    logger.auth(`Farmer profile updated`, {
      farmerId: farmer._id,
      updatedFields: Object.keys(updateData)
    });
    
    createResponse.success(res, 'Profile updated successfully', {
      user: farmer
    });
  })
]);

module.exports = router;