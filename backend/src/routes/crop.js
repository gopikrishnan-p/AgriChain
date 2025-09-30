const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');

const Crop = require('../models/Crop');
const { ErrorHandler, asyncHandler, createResponse } = require('../middleware/errorHandler');
const AuthMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');

/**
 * @route   GET /api/v1/crops
 * @desc    Get all crops (public endpoint for general browsing)
 * @access  Public
 */
router.get('/', [
  asyncHandler(async (req, res) => {
    const { 
      page = 1, 
      limit = 20, 
      stage, 
      cropName, 
      location, 
      organic,
      sortBy = 'updatedAt',
      sortOrder = 'desc'
    } = req.query;
    
    // Build query
    const query = { 
      status: 'active',
      isForSale: true
    };
    
    if (stage) {
      query.currentStage = stage;
    }
    
    if (cropName) {
      query.cropName = { $regex: cropName, $options: 'i' };
    }
    
    if (location) {
      query['farmLocation.address'] = { $regex: location, $options: 'i' };
    }
    
    if (organic === 'true') {
      query['certifications.type'] = 'organic';
    }
    
    // Build sort object
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;
    
    // Execute query
    const crops = await Crop.find(query)
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .populate('farmer', 'firstName lastName farmerProfile.farmName')
      .populate('certifications.certification', 'name type issuer')
      .select('cropId cropName variety currentStage farmLocation plantingDate harvestDate certifications qrCode marketInfo')
      .exec();
    
    const total = await Crop.countDocuments(query);
    
    createResponse.success(res, 'Crops retrieved successfully', {
      crops: crops.map(crop => ({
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
          name: cert.certification?.name
        })),
        marketInfo: crop.marketInfo,
        qrCode: crop.qrCode
      })),
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total,
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      }
    });
  })
]);

/**
 * @route   GET /api/v1/crops/:cropId
 * @desc    Get specific crop details
 * @access  Public
 */
router.get('/:cropId', [
  asyncHandler(async (req, res) => {
    const { cropId } = req.params;
    
    const crop = await Crop.findOne({ 
      cropId,
      status: 'active'
    })
    .populate('farmer', 'firstName lastName farmerProfile')
    .populate('certifications.certification')
    .populate('supplyChain.handler', 'firstName lastName role')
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
 * @route   GET /api/v1/crops/:cropId/history
 * @desc    Get crop supply chain history
 * @access  Public
 */
router.get('/:cropId/history', [
  asyncHandler(async (req, res) => {
    const { cropId } = req.params;
    
    const crop = await Crop.findOne({ 
      cropId,
      status: 'active'
    })
    .populate('supplyChain.handler', 'firstName lastName role')
    .select('cropId cropName supplyChain')
    .exec();
    
    if (!crop) {
      return createResponse.error(res, 'Crop not found', 404, 'CROP_NOT_FOUND');
    }
    
    const history = crop.supplyChain.map(entry => ({
      stage: entry.stage,
      timestamp: entry.timestamp,
      handler: entry.handler ? {
        name: `${entry.handler.firstName} ${entry.handler.lastName}`,
        role: entry.handler.role
      } : null,
      location: entry.location?.address,
      blockchainTxId: entry.txId,
      notes: entry.notes,
      verified: !!entry.txId
    })).sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    
    createResponse.success(res, 'Supply chain history retrieved successfully', {
      cropId: crop.cropId,
      cropName: crop.cropName,
      history
    });
  })
]);

module.exports = router;