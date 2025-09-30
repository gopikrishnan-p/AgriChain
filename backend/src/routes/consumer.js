const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');

const Crop = require('../models/Crop');
const { ErrorHandler, asyncHandler, createResponse } = require('../middleware/errorHandler');
const AuthMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');
const AlgorandService = require('../services/algorandService');

/**
 * @route   GET /api/v1/consumer/crops/trace/:cropId
 * @desc    Get complete traceability information for a crop
 * @access  Public
 */
router.get('/crops/trace/:cropId', [
  asyncHandler(async (req, res) => {
    const { cropId } = req.params;
    
    // Find crop with complete traceability data
    const crop = await Crop.findOne({ 
      cropId,
      status: 'active'
    })
    .populate('farmer', 'firstName lastName farmerProfile.farmName farmerProfile.certifications')
    .populate('certifications.certification', 'name type issuer validUntil')
    .populate('supplyChain.handler', 'firstName lastName role')
    .exec();
    
    if (!crop) {
      return createResponse.error(res, 'Crop not found', 404, 'CROP_NOT_FOUND');
    }
    
    try {
      // Get blockchain verification data
      const algorandService = new AlgorandService();
      const blockchainHistory = await algorandService.getCropHistory(cropId);
      
      // Prepare consumer-friendly traceability data
      const traceabilityData = {
        crop: {
          id: crop.cropId,
          name: crop.cropName,
          variety: crop.variety,
          currentStage: crop.currentStage,
          plantingDate: crop.plantingDate,
          harvestDate: crop.harvestDate,
          qrCode: crop.qrCode
        },
        farmer: {
          name: `${crop.farmer.firstName} ${crop.farmer.lastName}`,
          farmName: crop.farmer.farmerProfile?.farmName,
          location: crop.farmLocation.address,
          experience: crop.farmer.farmerProfile?.farmingExperience,
          certifications: crop.farmer.farmerProfile?.certifications || []
        },
        cultivation: {
          farmLocation: {
            coordinates: crop.farmLocation.coordinates,
            address: crop.farmLocation.address
          },
          cultivatedArea: crop.cultivatedArea,
          irrigationMethod: crop.cultivationData.irrigationMethod,
          seedType: crop.cultivationData.seedType,
          farmingMethods: crop.cultivationData.farmingMethods,
          soilType: crop.cultivationData.soilType
        },
        certifications: crop.certifications.map(cert => ({
          name: cert.certification?.name,
          type: cert.certification?.type,
          issuer: cert.certification?.issuer,
          issuedDate: cert.issuedDate,
          validUntil: cert.certification?.validUntil,
          certificateNumber: cert.certificateNumber,
          isValid: new Date(cert.certification?.validUntil) > new Date()
        })),
        supplyChain: crop.supplyChain.map(entry => ({
          stage: entry.stage,
          timestamp: entry.timestamp,
          location: entry.location?.address,
          handler: entry.handler ? {
            name: `${entry.handler.firstName} ${entry.handler.lastName}`,
            role: entry.handler.role
          } : null,
          blockchainTxId: entry.txId,
          notes: entry.notes,
          verified: !!entry.txId
        })).sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)),
        qualityAssurance: {
          pesticidesUsed: crop.cultivationData.pesticides || [],
          fertilizersUsed: crop.cultivationData.fertilizers || [],
          testResults: crop.qualityAssurance.testResults?.map(test => ({
            testType: test.testType,
            testDate: test.testDate,
            results: test.testResults,
            certificationBody: test.certificationBody,
            passed: test.testResults.passed || true
          })) || [],
          lastUpdated: crop.qualityAssurance.lastUpdated
        },
        blockchain: {
          verified: true,
          totalTransactions: blockchainHistory.length,
          lastVerified: new Date(),
          network: 'Algorand Testnet'
        }
      };
      
      logger.crop(`Traceability data accessed for crop`, {
        cropId,
        accessedBy: 'consumer',
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
      
      createResponse.success(res, 'Crop traceability data retrieved successfully', traceabilityData);
      
    } catch (blockchainError) {
      logger.error('Blockchain verification failed for traceability:', blockchainError);
      
      // Return data without blockchain verification
      const traceabilityData = {
        crop: {
          id: crop.cropId,
          name: crop.cropName,
          variety: crop.variety,
          currentStage: crop.currentStage,
          plantingDate: crop.plantingDate,
          harvestDate: crop.harvestDate,
          qrCode: crop.qrCode
        },
        farmer: {
          name: `${crop.farmer.firstName} ${crop.farmer.lastName}`,
          farmName: crop.farmer.farmerProfile?.farmName,
          location: crop.farmLocation.address
        },
        supplyChain: crop.supplyChain.map(entry => ({
          stage: entry.stage,
          timestamp: entry.timestamp,
          location: entry.location?.address,
          notes: entry.notes,
          verified: false
        })),
        blockchain: {
          verified: false,
          error: 'Unable to verify blockchain data',
          network: 'Algorand Testnet'
        }
      };
      
      createResponse.success(res, 'Crop traceability data retrieved (without blockchain verification)', traceabilityData);
    }
  })
]);

/**
 * @route   GET /api/v1/consumer/crops/search
 * @desc    Search crops by various criteria for consumers
 * @access  Public
 */
router.get('/crops/search', [
  asyncHandler(async (req, res) => {
    const { 
      q, // General search query
      cropName,
      location,
      organic,
      certifications,
      farmer,
      stage = 'ready_to_harvest,harvested,delivered',
      page = 1,
      limit = 20
    } = req.query;
    
    // Build search query
    const query = {
      status: 'active',
      currentStage: { $in: stage.split(',') }
    };
    
    // General text search
    if (q) {
      query.$or = [
        { cropName: { $regex: q, $options: 'i' } },
        { variety: { $regex: q, $options: 'i' } },
        { 'farmLocation.address': { $regex: q, $options: 'i' } }
      ];
    }
    
    // Specific crop name search
    if (cropName) {
      query.cropName = { $regex: cropName, $options: 'i' };
    }
    
    // Location-based search
    if (location) {
      query['farmLocation.address'] = { $regex: location, $options: 'i' };
    }
    
    // Organic certification filter
    if (organic === 'true') {
      query['certifications.type'] = 'organic';
    }
    
    // Specific certifications filter
    if (certifications) {
      const certTypes = certifications.split(',');
      query['certifications.type'] = { $in: certTypes };
    }
    
    // Farmer name search
    if (farmer) {
      // This will be handled in the populate lookup
    }
    
    // Execute search with pagination
    let searchQuery = Crop.find(query)
      .sort({ updatedAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .populate('farmer', 'firstName lastName farmerProfile.farmName')
      .populate('certifications.certification', 'name type issuer')
      .select('cropId cropName variety currentStage farmLocation plantingDate harvestDate certifications qrCode');
    
    // Add farmer name filter if provided
    if (farmer) {
      searchQuery = searchQuery.populate({
        path: 'farmer',
        match: {
          $or: [
            { firstName: { $regex: farmer, $options: 'i' } },
            { lastName: { $regex: farmer, $options: 'i' } },
            { 'farmerProfile.farmName': { $regex: farmer, $options: 'i' } }
          ]
        }
      });
    }
    
    const crops = await searchQuery.exec();
    
    // Filter out crops where farmer doesn't match (if farmer filter was applied)
    const filteredCrops = farmer ? crops.filter(crop => crop.farmer) : crops;
    
    const total = await Crop.countDocuments(query);
    
    // Prepare consumer-friendly response
    const consumerCrops = filteredCrops.map(crop => ({
      cropId: crop.cropId,
      cropName: crop.cropName,
      variety: crop.variety,
      currentStage: crop.currentStage,
      farmer: {
        name: `${crop.farmer?.firstName} ${crop.farmer?.lastName}`,
        farmName: crop.farmer?.farmerProfile?.farmName
      },
      location: crop.farmLocation.address,
      plantingDate: crop.plantingDate,
      harvestDate: crop.harvestDate,
      certifications: crop.certifications.map(cert => ({
        type: cert.certification?.type,
        name: cert.certification?.name,
        issuer: cert.certification?.issuer
      })),
      qrCode: crop.qrCode,
      traceabilityLink: `/api/v1/consumer/crops/trace/${crop.cropId}`
    }));
    
    createResponse.success(res, 'Crops search results retrieved successfully', {
      crops: consumerCrops,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total: filteredCrops.length,
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      },
      searchParams: {
        query: q,
        cropName,
        location,
        organic,
        certifications,
        farmer,
        stages: stage.split(',')
      }
    });
  })
]);

/**
 * @route   GET /api/v1/consumer/qr/:qrCode
 * @desc    Get crop information by scanning QR code
 * @access  Public
 */
router.get('/qr/:qrCode', [
  asyncHandler(async (req, res) => {
    const { qrCode } = req.params;
    
    // Find crop by QR code
    const crop = await Crop.findOne({ 
      qrCode,
      status: 'active'
    })
    .populate('farmer', 'firstName lastName farmerProfile.farmName')
    .populate('certifications.certification', 'name type issuer')
    .select('cropId cropName variety currentStage farmLocation certifications qrCode');
    
    if (!crop) {
      return createResponse.error(res, 'Invalid QR code or crop not found', 404, 'CROP_NOT_FOUND');
    }
    
    logger.qr(`QR code scanned`, {
      qrCode,
      cropId: crop.cropId,
      cropName: crop.cropName,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    
    // Return basic crop information and traceability link
    const qrResponse = {
      cropId: crop.cropId,
      cropName: crop.cropName,
      variety: crop.variety,
      currentStage: crop.currentStage,
      farmer: {
        name: `${crop.farmer.firstName} ${crop.farmer.lastName}`,
        farmName: crop.farmer.farmerProfile?.farmName
      },
      location: crop.farmLocation.address,
      certifications: crop.certifications.map(cert => ({
        type: cert.certification?.type,
        name: cert.certification?.name
      })),
      traceabilityLink: `/api/v1/consumer/crops/trace/${crop.cropId}`,
      scannedAt: new Date()
    };
    
    createResponse.success(res, 'QR code scanned successfully', qrResponse);
  })
]);

/**
 * @route   GET /api/v1/consumer/farmers/:farmerId
 * @desc    Get public farmer profile information
 * @access  Public
 */
router.get('/farmers/:farmerId', [
  asyncHandler(async (req, res) => {
    const { farmerId } = req.params;
    
    const farmer = await Crop.aggregate([
      { $match: { farmer: new mongoose.Types.ObjectId(farmerId), status: 'active' } },
      {
        $lookup: {
          from: 'users',
          localField: 'farmer',
          foreignField: '_id',
          as: 'farmerDetails'
        }
      },
      { $unwind: '$farmerDetails' },
      {
        $group: {
          _id: '$farmer',
          farmerInfo: { $first: '$farmerDetails' },
          totalCrops: { $sum: 1 },
          cropsGrown: { $addToSet: '$cropName' },
          varieties: { $addToSet: '$variety' },
          totalArea: { $sum: '$cultivatedArea' },
          avgArea: { $avg: '$cultivatedArea' }
        }
      }
    ]);
    
    if (!farmer.length) {
      return createResponse.error(res, 'Farmer not found or has no active crops', 404, 'FARMER_NOT_FOUND');
    }
    
    const farmerData = farmer[0];
    const farmerInfo = farmerData.farmerInfo;
    
    // Get recent crops for this farmer
    const recentCrops = await Crop.find({ 
      farmer: farmerId, 
      status: 'active' 
    })
    .sort({ updatedAt: -1 })
    .limit(10)
    .select('cropId cropName variety currentStage plantingDate harvestDate qrCode')
    .exec();
    
    const publicProfile = {
      farmer: {
        name: `${farmerInfo.firstName} ${farmerInfo.lastName}`,
        farmName: farmerInfo.farmerProfile?.farmName,
        location: farmerInfo.address?.state || 'India',
        farmingExperience: farmerInfo.farmerProfile?.farmingExperience,
        farmSize: farmerInfo.farmerProfile?.farmSize,
        farmingMethods: farmerInfo.farmerProfile?.farmingMethods,
        certifications: farmerInfo.farmerProfile?.certifications || []
      },
      statistics: {
        totalCrops: farmerData.totalCrops,
        cropsGrown: farmerData.cropsGrown,
        varieties: farmerData.varieties,
        totalArea: farmerData.totalArea,
        avgAreaPerCrop: farmerData.avgArea
      },
      recentCrops: recentCrops.map(crop => ({
        cropId: crop.cropId,
        cropName: crop.cropName,
        variety: crop.variety,
        currentStage: crop.currentStage,
        plantingDate: crop.plantingDate,
        harvestDate: crop.harvestDate,
        traceabilityLink: `/api/v1/consumer/crops/trace/${crop.cropId}`
      }))
    };
    
    createResponse.success(res, 'Farmer profile retrieved successfully', publicProfile);
  })
]);

/**
 * @route   GET /api/v1/consumer/stats
 * @desc    Get general platform statistics for consumers
 * @access  Public
 */
router.get('/stats', [
  asyncHandler(async (req, res) => {
    // Get platform-wide statistics
    const totalCrops = await Crop.countDocuments({ status: 'active' });
    const totalFarmers = await Crop.distinct('farmer').countDocuments();
    
    // Get crop distribution
    const cropDistribution = await Crop.aggregate([
      { $match: { status: 'active' } },
      {
        $group: {
          _id: '$cropName',
          count: { $sum: 1 },
          totalArea: { $sum: '$cultivatedArea' }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);
    
    // Get geographic distribution
    const stateDistribution = await Crop.aggregate([
      { $match: { status: 'active' } },
      {
        $lookup: {
          from: 'users',
          localField: 'farmer',
          foreignField: '_id',
          as: 'farmerDetails'
        }
      },
      { $unwind: '$farmerDetails' },
      {
        $group: {
          _id: '$farmerDetails.address.state',
          crops: { $sum: 1 },
          farmers: { $addToSet: '$farmer' }
        }
      },
      {
        $project: {
          state: '$_id',
          crops: 1,
          farmers: { $size: '$farmers' }
        }
      },
      { $sort: { crops: -1 } }
    ]);
    
    // Get certification statistics
    const certificationStats = await Crop.aggregate([
      { $match: { status: 'active', 'certifications.0': { $exists: true } } },
      { $unwind: '$certifications' },
      {
        $lookup: {
          from: 'certifications',
          localField: 'certifications.certification',
          foreignField: '_id',
          as: 'certDetails'
        }
      },
      { $unwind: '$certDetails' },
      {
        $group: {
          _id: '$certDetails.type',
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);
    
    const platformStats = {
      overview: {
        totalCrops,
        totalFarmers,
        totalArea: await Crop.aggregate([
          { $match: { status: 'active' } },
          { $group: { _id: null, total: { $sum: '$cultivatedArea' } } }
        ]).then(result => result[0]?.total || 0)
      },
      cropDistribution,
      geographicDistribution: stateDistribution,
      certificationStats,
      lastUpdated: new Date()
    };
    
    createResponse.success(res, 'Platform statistics retrieved successfully', platformStats);
  })
]);

/**
 * @route   POST /api/v1/consumer/feedback
 * @desc    Submit feedback about the platform or a specific crop
 * @access  Public
 */
router.post('/feedback', [
  body('type').isIn(['general', 'crop', 'suggestion', 'issue']).withMessage('Invalid feedback type'),
  body('message').trim().isLength({ min: 10, max: 1000 }).withMessage('Feedback message must be between 10 and 1000 characters'),
  body('cropId').optional().notEmpty().withMessage('Crop ID is required for crop-specific feedback'),
  body('email').optional().isEmail().withMessage('Valid email address required'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { type, message, cropId, email, rating } = req.body;
    
    // If crop-specific feedback, verify crop exists
    if (type === 'crop' && cropId) {
      const crop = await Crop.findOne({ cropId, status: 'active' });
      if (!crop) {
        return createResponse.error(res, 'Crop not found', 404, 'CROP_NOT_FOUND');
      }
    }
    
    // Log feedback (in a real system, this would be stored in a feedback collection)
    logger.info(`Consumer feedback received`, {
      type,
      cropId,
      email: email || 'anonymous',
      rating,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      timestamp: new Date()
    });
    
    // TODO: Store feedback in database and send notifications
    // const feedback = new Feedback({ type, message, cropId, email, rating, ip: req.ip });
    // await feedback.save();
    
    createResponse.success(res, 'Thank you for your feedback! We appreciate your input.');
  })
]);

module.exports = router;