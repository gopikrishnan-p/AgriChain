const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');

const Payment = require('../models/Payment');
const { ErrorHandler, asyncHandler, createResponse } = require('../middleware/errorHandler');
const AuthMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');

/**
 * @route   GET /api/v1/payments
 * @desc    Get user's payment history
 * @access  Private
 */
router.get('/', [
  AuthMiddleware.authenticate,
  
  asyncHandler(async (req, res) => {
    const { 
      page = 1, 
      limit = 10, 
      status, 
      startDate, 
      endDate 
    } = req.query;
    
    // Build query based on user role
    let query = {};
    
    if (req.user.role === 'farmer') {
      query.farmer = req.user._id;
    } else if (req.user.role === 'buyer') {
      query.buyer = req.user._id;
    } else {
      return createResponse.error(res, 'Unauthorized to view payments', 403, 'UNAUTHORIZED');
    }
    
    if (status) {
      query.status = status;
    }
    
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }
    
    // Execute query
    const payments = await Payment.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .populate('farmer', 'firstName lastName farmerProfile.farmName')
      .populate('buyer', 'firstName lastName buyerProfile.companyName')
      .populate('crop', 'cropId cropName variety')
      .exec();
    
    const total = await Payment.countDocuments(query);
    
    createResponse.success(res, 'Payment history retrieved successfully', {
      payments,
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
 * @route   GET /api/v1/payments/:paymentId
 * @desc    Get specific payment details
 * @access  Private (owner only)
 */
router.get('/:paymentId', [
  AuthMiddleware.authenticate,
  
  asyncHandler(async (req, res) => {
    const { paymentId } = req.params;
    
    let query = { _id: paymentId };
    
    // Restrict access based on user role
    if (req.user.role === 'farmer') {
      query.farmer = req.user._id;
    } else if (req.user.role === 'buyer') {
      query.buyer = req.user._id;
    } else if (req.user.role !== 'admin') {
      return createResponse.error(res, 'Unauthorized to view this payment', 403, 'UNAUTHORIZED');
    }
    
    const payment = await Payment.findOne(query)
      .populate('farmer', 'firstName lastName farmerProfile walletAddress')
      .populate('buyer', 'firstName lastName buyerProfile walletAddress')
      .populate('crop', 'cropId cropName variety currentStage')
      .exec();
    
    if (!payment) {
      return createResponse.error(res, 'Payment not found', 404, 'PAYMENT_NOT_FOUND');
    }
    
    createResponse.success(res, 'Payment details retrieved successfully', {
      payment
    });
  })
]);

/**
 * @route   GET /api/v1/payments/stats/summary
 * @desc    Get payment statistics for the user
 * @access  Private
 */
router.get('/stats/summary', [
  AuthMiddleware.authenticate,
  
  asyncHandler(async (req, res) => {
    let matchQuery = {};
    
    if (req.user.role === 'farmer') {
      matchQuery.farmer = req.user._id;
    } else if (req.user.role === 'buyer') {
      matchQuery.buyer = req.user._id;
    } else {
      return createResponse.error(res, 'Unauthorized to view payment stats', 403, 'UNAUTHORIZED');
    }
    
    // Get payment statistics
    const stats = await Payment.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' }
        }
      }
    ]);
    
    // Get total counts
    const totalPayments = await Payment.countDocuments(matchQuery);
    const totalEarnings = await Payment.aggregate([
      { $match: { ...matchQuery, status: 'completed' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);
    
    // Get recent payments
    const recentPayments = await Payment.find(matchQuery)
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('farmer', 'firstName lastName')
      .populate('buyer', 'firstName lastName')
      .populate('crop', 'cropId cropName')
      .select('amount status createdAt farmer buyer crop')
      .exec();
    
    createResponse.success(res, 'Payment statistics retrieved successfully', {
      summary: {
        totalPayments,
        totalEarnings: totalEarnings[0]?.total || 0,
        paymentsByStatus: stats
      },
      recentPayments
    });
  })
]);

module.exports = router;