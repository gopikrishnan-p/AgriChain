const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Consumer routes are working!',
    data: {
      endpoint: '/api/consumer',
      availableRoutes: [
        'GET /api/consumer - This test endpoint',
        'GET /api/consumer/products - Browse products (coming soon)',
        'POST /api/consumer/qr/verify - Verify product QR code (coming soon)',
        'GET /api/consumer/history - Purchase history (coming soon)'
      ]
    }
  });
});

router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Consumer test route working',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;