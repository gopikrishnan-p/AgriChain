const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Buyer routes are working!',
    data: {
      endpoint: '/api/buyer',
      availableRoutes: [
        'GET /api/buyer - This test endpoint',
        'GET /api/buyer/crops - Browse available crops (coming soon)',
        'POST /api/buyer/purchase - Make purchase (coming soon)',
        'GET /api/buyer/orders - List orders (coming soon)'
      ]
    }
  });
});

router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Buyer test route working',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;