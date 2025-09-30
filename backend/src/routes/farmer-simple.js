const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Farmer routes are working!',
    data: {
      endpoint: '/api/farmer',
      availableRoutes: [
        'GET /api/farmer - This test endpoint',
        'POST /api/farmer/crops - Register new crop (coming soon)',
        'GET /api/farmer/crops - List crops (coming soon)',
        'GET /api/farmer/dashboard - Dashboard stats (coming soon)'
      ]
    }
  });
});

router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Farmer test route working',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;