const express = require('express');
const router = express.Router();

/**
 * Simple test route to verify auth routing works
 */
router.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Auth routes are working!',
    data: {
      endpoint: '/api/auth',
      availableRoutes: [
        'GET /api/auth - This test endpoint',
        'POST /api/auth/register - User registration (coming soon)',
        'POST /api/auth/login - User login (coming soon)'
      ]
    }
  });
});

router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Auth test route working',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;