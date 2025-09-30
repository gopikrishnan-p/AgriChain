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
 * @route   GET /api/v1/buyer/crops
 * @desc    Browse available crops for purchase
 * @access  Private (Buyer only)
 */
router.get('/crops', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['buyer']),
  
  asyncHandler(async (req, res) => {
    const { 
      page = 1, 
      limit = 10, 
      cropName, 
      variety, 
      location, 
      minPrice, 
      maxPrice,
      organic,
      stage = 'ready_to_harvest,harvested',
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;
    
    // Build query for available crops
    const query = {
      currentStage: { $in: stage.split(',') },
      status: 'active',
      isForSale: true
    };
    
    // Filter by crop name
    if (cropName) {
      query.cropName = { $regex: cropName, $options: 'i' };
    }
    
    // Filter by variety
    if (variety) {
      query.variety = { $regex: variety, $options: 'i' };
    }
    
    // Filter by price range
    if (minPrice || maxPrice) {
      query.marketInfo = query.marketInfo || {};
      if (minPrice) query['marketInfo.pricePerUnit'] = { $gte: parseFloat(minPrice) };
      if (maxPrice) {
        query['marketInfo.pricePerUnit'] = { 
          ...query['marketInfo.pricePerUnit'],
          $lte: parseFloat(maxPrice) 
        };
      }
    }
    
    // Filter by organic certification
    if (organic === 'true') {
      query['certifications.type'] = 'organic';
    }
    
    // Location-based filtering (if provided)
    if (location) {
      const [longitude, latitude, radius = 50] = location.split(',');
      if (longitude && latitude) {
        query.farmLocation = {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [parseFloat(longitude), parseFloat(latitude)]
            },
            $maxDistance: parseFloat(radius) * 1000 // Convert km to meters
          }
        };
      }
    }
    
    // Build sort object
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;
    
    // Execute query with pagination
    const crops = await Crop.find(query)
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .populate('farmer', 'firstName lastName farmerProfile.farmName farmerProfile.certifications')
      .populate('certifications.certification', 'name type issuer')
      .select('-supplyChain -qualityAssurance.testResults') // Exclude detailed data for listing
      .exec();
    
    const total = await Crop.countDocuments(query);
    
    createResponse.success(res, 'Available crops retrieved successfully', {
      crops,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total,
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      },
      filters: {
        cropName,
        variety,
        location,
        priceRange: { min: minPrice, max: maxPrice },
        organic,
        stages: stage.split(',')
      }
    });
  })
]);

/**
 * @route   GET /api/v1/buyer/crops/:cropId
 * @desc    Get detailed information about a specific crop for purchase
 * @access  Private (Buyer only)
 */
router.get('/crops/:cropId', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['buyer']),
  
  asyncHandler(async (req, res) => {
    const { cropId } = req.params;
    
    const crop = await Crop.findOne({ 
      cropId,
      status: 'active',
      isForSale: true
    })
    .populate('farmer', 'firstName lastName email farmerProfile walletAddress')
    .populate('certifications.certification')
    .populate('supplyChain.handler', 'firstName lastName')
    .exec();
    
    if (!crop) {
      return createResponse.error(res, 'Crop not found or not available for sale', 404, 'CROP_NOT_FOUND');
    }
    
    // Get blockchain verification
    try {
      const algorandService = new AlgorandService();
      const blockchainData = await algorandService.getCropDetails(cropId);
      
      createResponse.success(res, 'Crop details retrieved successfully', {
        crop,
        blockchainVerification: {
          verified: true,
          lastTxId: crop.supplyChain[crop.supplyChain.length - 1]?.txId,
          onChainData: blockchainData
        }
      });
    } catch (blockchainError) {
      logger.error('Blockchain verification failed:', blockchainError);
      
      createResponse.success(res, 'Crop details retrieved successfully', {
        crop,
        blockchainVerification: {
          verified: false,
          error: 'Unable to verify blockchain data'
        }
      });
    }
  })
]);

/**
 * @route   POST /api/v1/buyer/orders
 * @desc    Create a purchase order for crops
 * @access  Private (Buyer only)
 */
router.post('/orders', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['buyer']),
  
  body('cropId').notEmpty().withMessage('Crop ID is required'),
  body('quantity').isFloat({ min: 0.1 }).withMessage('Quantity must be at least 0.1'),
  body('pricePerUnit').isFloat({ min: 0 }).withMessage('Price per unit must be positive'),
  body('deliveryAddress').isObject().withMessage('Delivery address is required'),
  body('deliveryAddress.coordinates').isArray({ min: 2, max: 2 }).withMessage('Delivery coordinates required'),
  body('deliveryDate').isISO8601().withMessage('Valid delivery date is required'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const buyer = req.user;
    const { cropId, quantity, pricePerUnit, deliveryAddress, deliveryDate, notes } = req.body;
    
    // Verify buyer profile completeness
    if (!buyer.buyerProfile || !buyer.isKYCVerified) {
      return createResponse.error(res, 'Please complete your buyer profile and KYC verification', 400, 'PROFILE_INCOMPLETE');
    }
    
    // Find the crop
    const crop = await Crop.findOne({ 
      cropId,
      status: 'active',
      isForSale: true
    }).populate('farmer');
    
    if (!crop) {
      return createResponse.error(res, 'Crop not found or not available for sale', 404, 'CROP_NOT_FOUND');
    }
    
    // Check if sufficient quantity is available
    if (quantity > crop.marketInfo.availableQuantity) {
      return createResponse.error(res, 
        `Insufficient quantity available. Only ${crop.marketInfo.availableQuantity} units available`, 
        400, 'INSUFFICIENT_QUANTITY'
      );
    }
    
    // Calculate total amount
    const totalAmount = quantity * pricePerUnit;
    
    try {
      // Create escrow payment on blockchain
      const algorandService = new AlgorandService();
      const escrowTxId = await algorandService.createEscrowPayment({
        buyerAddress: buyer.walletAddress,
        farmerAddress: crop.farmer.walletAddress,
        amount: totalAmount,
        cropId: cropId,
        deliveryDate: new Date(deliveryDate).getTime()
      });
      
      // Create payment record
      const payment = new Payment({
        buyer: buyer._id,
        farmer: crop.farmer._id,
        crop: crop._id,
        amount: totalAmount,
        quantity,
        pricePerUnit,
        deliveryAddress: {
          type: 'Point',
          coordinates: deliveryAddress.coordinates,
          address: deliveryAddress.address
        },
        expectedDeliveryDate: deliveryDate,
        status: 'escrow_funded',
        escrowTxId,
        terms: {
          deliveryTerms: notes,
          qualityRequirements: buyer.buyerProfile.qualityRequirements,
          paymentTerms: 'Automatic release upon delivery confirmation'
        }
      });
      
      await payment.save();
      
      // Update crop availability
      crop.marketInfo.availableQuantity -= quantity;
      if (crop.marketInfo.availableQuantity <= 0) {
        crop.isForSale = false;
      }
      
      // Add to crop's sales history
      crop.marketInfo.salesHistory.push({
        buyer: buyer._id,
        quantity,
        pricePerUnit,
        saleDate: new Date(),
        paymentId: payment._id
      });
      
      await crop.save();
      
      logger.payment(`Purchase order created successfully`, {
        paymentId: payment._id,
        cropId,
        buyerId: buyer._id,
        farmerId: crop.farmer._id,
        amount: totalAmount,
        quantity,
        escrowTxId
      });
      
      // TODO: Send notifications to farmer and buyer
      // await sendOrderNotifications(payment);
      
      createResponse.success(res, 'Purchase order created successfully', {
        order: {
          id: payment._id,
          cropId,
          quantity,
          totalAmount,
          status: payment.status,
          escrowTxId,
          expectedDeliveryDate: payment.expectedDeliveryDate
        }
      }, 201);
      
    } catch (blockchainError) {
      logger.error('Blockchain escrow creation failed:', blockchainError);
      return createResponse.error(res, 'Failed to create escrow payment on blockchain', 500, 'BLOCKCHAIN_ERROR');
    }
  })
]);

/**
 * @route   GET /api/v1/buyer/orders
 * @desc    Get all purchase orders for the buyer
 * @access  Private (Buyer only)
 */
router.get('/orders', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['buyer']),
  
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 10, status, startDate, endDate } = req.query;
    
    // Build query
    const query = { buyer: req.user._id };
    
    if (status) {
      query.status = status;
    }
    
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }
    
    // Execute query with pagination
    const orders = await Payment.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .populate('farmer', 'firstName lastName farmerProfile.farmName')
      .populate('crop', 'cropId cropName variety currentStage')
      .exec();
    
    const total = await Payment.countDocuments(query);
    
    createResponse.success(res, 'Purchase orders retrieved successfully', {
      orders,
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
 * @route   GET /api/v1/buyer/orders/:orderId
 * @desc    Get detailed information about a specific order
 * @access  Private (Buyer only - own orders)
 */
router.get('/orders/:orderId', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['buyer']),
  
  asyncHandler(async (req, res) => {
    const { orderId } = req.params;
    
    const order = await Payment.findOne({
      _id: orderId,
      buyer: req.user._id
    })
    .populate('farmer', 'firstName lastName email farmerProfile walletAddress')
    .populate('crop', 'cropId cropName variety currentStage supplyChain qualityAssurance')
    .exec();
    
    if (!order) {
      return createResponse.error(res, 'Order not found', 404, 'ORDER_NOT_FOUND');
    }
    
    createResponse.success(res, 'Order details retrieved successfully', {
      order
    });
  })
]);

/**
 * @route   POST /api/v1/buyer/orders/:orderId/confirm-delivery
 * @desc    Confirm delivery and release escrow payment
 * @access  Private (Buyer only)
 */
router.post('/orders/:orderId/confirm-delivery', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['buyer']),
  
  body('deliveryConfirmed').isBoolean().withMessage('Delivery confirmation is required'),
  body('qualityRating').optional().isFloat({ min: 1, max: 5 }).withMessage('Quality rating must be between 1 and 5'),
  body('feedback').optional().trim().isLength({ max: 500 }).withMessage('Feedback must be less than 500 characters'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { orderId } = req.params;
    const { deliveryConfirmed, qualityRating, feedback } = req.body;
    
    const order = await Payment.findOne({
      _id: orderId,
      buyer: req.user._id,
      status: 'delivered'
    }).populate('crop');
    
    if (!order) {
      return createResponse.error(res, 'Order not found or not in delivered status', 404, 'ORDER_NOT_FOUND');
    }
    
    if (!deliveryConfirmed) {
      return createResponse.error(res, 'Cannot confirm delivery without confirmation', 400, 'DELIVERY_NOT_CONFIRMED');
    }
    
    try {
      // Release escrow payment on blockchain
      const algorandService = new AlgorandService();
      const releaseTxId = await algorandService.releaseEscrowPayment({
        escrowTxId: order.escrowTxId,
        buyerConfirmation: true,
        deliveryConfirmed: true
      });
      
      // Update order status
      order.status = 'completed';
      order.deliveryConfirmation = {
        confirmedAt: new Date(),
        confirmedBy: req.user._id,
        qualityRating: qualityRating || null,
        feedback: feedback || null
      };
      order.completionTxId = releaseTxId;
      
      await order.save();
      
      // Update crop delivery status
      if (order.crop) {
        order.crop.supplyChain.push({
          stage: 'delivered',
          timestamp: new Date(),
          handler: req.user._id,
          txId: releaseTxId,
          notes: `Delivery confirmed by buyer. ${feedback ? 'Feedback: ' + feedback : ''}`
        });
        
        await order.crop.save();
      }
      
      logger.payment(`Delivery confirmed and payment released`, {
        orderId: order._id,
        buyerId: req.user._id,
        farmerId: order.farmer,
        amount: order.amount,
        qualityRating,
        releaseTxId
      });
      
      createResponse.success(res, 'Delivery confirmed and payment released successfully', {
        order: {
          id: order._id,
          status: order.status,
          completionTxId: order.completionTxId,
          deliveryConfirmation: order.deliveryConfirmation
        }
      });
      
    } catch (blockchainError) {
      logger.error('Blockchain payment release failed:', blockchainError);
      return createResponse.error(res, 'Failed to release payment on blockchain', 500, 'BLOCKCHAIN_ERROR');
    }
  })
]);

/**
 * @route   POST /api/v1/buyer/orders/:orderId/dispute
 * @desc    Raise a dispute for an order
 * @access  Private (Buyer only)
 */
router.post('/orders/:orderId/dispute', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['buyer']),
  
  body('reason').notEmpty().withMessage('Dispute reason is required'),
  body('description').trim().isLength({ min: 10, max: 1000 }).withMessage('Description must be between 10 and 1000 characters'),
  body('evidence').optional().isArray().withMessage('Evidence must be an array'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { orderId } = req.params;
    const { reason, description, evidence } = req.body;
    
    const order = await Payment.findOne({
      _id: orderId,
      buyer: req.user._id,
      status: { $in: ['delivered', 'escrow_funded'] }
    });
    
    if (!order) {
      return createResponse.error(res, 'Order not found or cannot be disputed', 404, 'ORDER_NOT_FOUND');
    }
    
    // Check if dispute already exists
    if (order.dispute.status !== 'none') {
      return createResponse.error(res, 'Dispute already exists for this order', 400, 'DISPUTE_EXISTS');
    }
    
    // Create dispute
    order.dispute = {
      status: 'open',
      raisedBy: req.user._id,
      reason,
      description,
      evidence: evidence || [],
      raisedAt: new Date()
    };
    
    order.status = 'disputed';
    
    await order.save();
    
    logger.payment(`Dispute raised for order`, {
      orderId: order._id,
      buyerId: req.user._id,
      farmerId: order.farmer,
      reason,
      description
    });
    
    // TODO: Send dispute notifications
    // await sendDisputeNotifications(order);
    
    createResponse.success(res, 'Dispute raised successfully', {
      dispute: order.dispute
    });
  })
]);

/**
 * @route   GET /api/v1/buyer/dashboard
 * @desc    Get buyer dashboard statistics
 * @access  Private (Buyer only)
 */
router.get('/dashboard', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['buyer']),
  
  asyncHandler(async (req, res) => {
    const buyerId = req.user._id;
    
    // Get order statistics
    const orderStats = await Payment.aggregate([
      { $match: { buyer: new mongoose.Types.ObjectId(buyerId) } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' }
        }
      }
    ]);
    
    // Get recent orders
    const recentOrders = await Payment.find({ buyer: buyerId })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('farmer', 'firstName lastName farmerProfile.farmName')
      .populate('crop', 'cropId cropName variety')
      .select('amount status createdAt farmer crop quantity')
      .exec();
    
    // Get favorite crops/farmers
    const favoriteCrops = await Payment.aggregate([
      { $match: { buyer: new mongoose.Types.ObjectId(buyerId), status: 'completed' } },
      { $lookup: { from: 'crops', localField: 'crop', foreignField: '_id', as: 'cropDetails' } },
      { $unwind: '$cropDetails' },
      {
        $group: {
          _id: '$cropDetails.cropName',
          count: { $sum: 1 },
          totalQuantity: { $sum: '$quantity' },
          avgRating: { $avg: '$deliveryConfirmation.qualityRating' }
        }
      },
      { $sort: { count: -1 } },
      { $limit: 5 }
    ]);
    
    // Calculate totals
    const totalOrders = await Payment.countDocuments({ buyer: buyerId });
    const totalSpent = await Payment.aggregate([
      { $match: { buyer: new mongoose.Types.ObjectId(buyerId), status: 'completed' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);
    
    createResponse.success(res, 'Dashboard data retrieved successfully', {
      statistics: {
        totalOrders,
        totalSpent: totalSpent[0]?.total || 0,
        ordersByStatus: orderStats,
        favoriteCrops
      },
      recentActivity: {
        orders: recentOrders
      }
    });
  })
]);

/**
 * @route   PUT /api/v1/buyer/profile
 * @desc    Update buyer profile
 * @access  Private (Buyer only)
 */
router.put('/profile', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['buyer']),
  
  body('buyerProfile.companyName').optional().trim().isLength({ min: 2 }).withMessage('Company name must be at least 2 characters'),
  body('buyerProfile.businessType').optional().isIn(['retailer', 'wholesaler', 'processor', 'exporter', 'restaurant', 'individual'])
    .withMessage('Invalid business type'),
  body('buyerProfile.annualVolume').optional().isFloat({ min: 0 }).withMessage('Annual volume must be a positive number'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const updateData = req.body;
    const buyer = await User.findById(req.user._id);
    
    // Update profile fields
    if (updateData.buyerProfile) {
      buyer.buyerProfile = { ...buyer.buyerProfile, ...updateData.buyerProfile };
    }
    
    if (updateData.address) {
      buyer.address = updateData.address;
    }
    
    await buyer.save();
    
    logger.auth(`Buyer profile updated`, {
      buyerId: buyer._id,
      updatedFields: Object.keys(updateData)
    });
    
    createResponse.success(res, 'Profile updated successfully', {
      user: buyer
    });
  })
]);

module.exports = router;