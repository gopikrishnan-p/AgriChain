const express = require('express');
const router = express.Router();
const QRCode = require('qrcode');
const { body, validationResult } = require('express-validator');

const Crop = require('../models/Crop');
const { ErrorHandler, asyncHandler, createResponse } = require('../middleware/errorHandler');
const AuthMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');

/**
 * @route   POST /api/v1/qr/generate
 * @desc    Generate QR code for a crop
 * @access  Private (Farmer only)
 */
router.post('/generate', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['farmer']),
  
  body('cropId').notEmpty().withMessage('Crop ID is required'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { cropId } = req.body;
    
    // Find the crop
    const crop = await Crop.findOne({
      cropId,
      farmer: req.user._id
    });
    
    if (!crop) {
      return createResponse.error(res, 'Crop not found or unauthorized', 404, 'CROP_NOT_FOUND');
    }
    
    // Check if QR code already exists
    if (crop.qrCode) {
      return createResponse.success(res, 'QR code already exists for this crop', {
        cropId: crop.cropId,
        qrCode: crop.qrCode,
        qrCodeUrl: `${process.env.QR_CODE_BASE_URL || 'http://localhost:5000'}/api/v1/qr/${crop.qrCode}`
      });
    }
    
    // Generate unique QR code
    const qrCodeValue = `QR_${crop.cropId}_${Date.now()}`;
    
    try {
      // Generate QR code image as base64
      const qrCodeImage = await QRCode.toDataURL(
        `${process.env.QR_CODE_BASE_URL || 'http://localhost:5000'}/api/v1/qr/${qrCodeValue}`,
        {
          errorCorrectionLevel: process.env.QR_CODE_ERROR_LEVEL || 'M',
          type: 'image/png',
          quality: 0.92,
          margin: 1,
          color: {
            dark: '#000000',
            light: '#FFFFFF'
          }
        }
      );
      
      // Update crop with QR code
      crop.qrCode = qrCodeValue;
      await crop.save();
      
      logger.qr(`QR code generated successfully`, {
        cropId: crop.cropId,
        qrCode: qrCodeValue,
        farmerId: req.user._id
      });
      
      createResponse.success(res, 'QR code generated successfully', {
        cropId: crop.cropId,
        qrCode: qrCodeValue,
        qrCodeImage,
        qrCodeUrl: `${process.env.QR_CODE_BASE_URL || 'http://localhost:5000'}/api/v1/qr/${qrCodeValue}`,
        scanUrl: `/api/v1/consumer/qr/${qrCodeValue}`
      });
      
    } catch (error) {
      logger.error('QR code generation failed:', error);
      return createResponse.error(res, 'Failed to generate QR code', 500, 'QR_GENERATION_ERROR');
    }
  })
]);

/**
 * @route   GET /api/v1/qr/:qrCode
 * @desc    Get crop information by QR code (same as consumer endpoint but with redirect)
 * @access  Public
 */
router.get('/:qrCode', [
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
      // Check if this is a web browser request for redirect to web interface
      const userAgent = req.get('User-Agent') || '';
      const isWebBrowser = userAgent.includes('Mozilla') || userAgent.includes('Chrome') || userAgent.includes('Safari');
      
      if (isWebBrowser) {
        // Redirect to web interface with error
        return res.redirect(`${process.env.WEB_APP_URL || 'http://localhost:3000'}/scan?error=invalid_qr`);
      }
      
      return createResponse.error(res, 'Invalid QR code or crop not found', 404, 'CROP_NOT_FOUND');
    }
    
    logger.qr(`QR code accessed`, {
      qrCode,
      cropId: crop.cropId,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    
    // Check if this is a web browser request
    const userAgent = req.get('User-Agent') || '';
    const isWebBrowser = userAgent.includes('Mozilla') || userAgent.includes('Chrome') || userAgent.includes('Safari');
    
    if (isWebBrowser) {
      // Redirect to web interface
      return res.redirect(`${process.env.WEB_APP_URL || 'http://localhost:3000'}/trace/${crop.cropId}`);
    }
    
    // Return JSON for API calls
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
 * @route   POST /api/v1/qr/scan
 * @desc    Record QR code scan event (for analytics)
 * @access  Public
 */
router.post('/scan', [
  body('qrCode').notEmpty().withMessage('QR code is required'),
  body('location').optional().isObject().withMessage('Location must be an object'),
  
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return createResponse.error(res, 'Validation failed', 400, 'VALIDATION_ERROR', errors.array());
    }
    
    const { qrCode, location, userAgent, additionalData } = req.body;
    
    // Find the crop
    const crop = await Crop.findOne({ qrCode, status: 'active' });
    
    if (!crop) {
      return createResponse.error(res, 'Invalid QR code', 404, 'INVALID_QR_CODE');
    }
    
    // Log scan event
    logger.qr(`QR code scanned via API`, {
      qrCode,
      cropId: crop.cropId,
      cropName: crop.cropName,
      scanLocation: location,
      ip: req.ip,
      userAgent: userAgent || req.get('User-Agent'),
      additionalData,
      timestamp: new Date()
    });
    
    // TODO: Store scan analytics in database
    // const scanEvent = new QRScan({
    //   crop: crop._id,
    //   qrCode,
    //   scanLocation: location,
    //   ip: req.ip,
    //   userAgent: userAgent || req.get('User-Agent'),
    //   additionalData
    // });
    // await scanEvent.save();
    
    createResponse.success(res, 'Scan event recorded successfully', {
      cropId: crop.cropId,
      cropName: crop.cropName,
      traceabilityLink: `/api/v1/consumer/crops/trace/${crop.cropId}`,
      scannedAt: new Date()
    });
  })
]);

/**
 * @route   GET /api/v1/qr/crop/:cropId/analytics
 * @desc    Get QR code scan analytics for a crop
 * @access  Private (Farmer only - own crops)
 */
router.get('/crop/:cropId/analytics', [
  AuthMiddleware.authenticate,
  AuthMiddleware.authorize(['farmer']),
  
  asyncHandler(async (req, res) => {
    const { cropId } = req.params;
    
    const crop = await Crop.findOne({
      cropId,
      farmer: req.user._id
    });
    
    if (!crop) {
      return createResponse.error(res, 'Crop not found or unauthorized', 404, 'CROP_NOT_FOUND');
    }
    
    // TODO: Implement scan analytics from database
    // For now, return basic information
    const analytics = {
      cropId: crop.cropId,
      cropName: crop.cropName,
      qrCode: crop.qrCode,
      qrCodeGenerated: crop.qrCode ? true : false,
      // totalScans: await QRScan.countDocuments({ crop: crop._id }),
      // lastScanned: await QRScan.findOne({ crop: crop._id }).sort({ createdAt: -1 }).select('createdAt'),
      // scansByDay: await QRScan.aggregate([...]) // Daily scan statistics
      totalScans: 'Analytics coming soon',
      lastScanned: null,
      scansByDay: []
    };
    
    createResponse.success(res, 'QR analytics retrieved successfully', analytics);
  })
]);

module.exports = router;