const express = require('express');
const authenticate = require('../middleware/auth.middleware');
const auditLogController = require('../controllers/auditLog.controller');

const router = express.Router();

// Protected Gateway Endpoint
router.get('/protected', authenticate, (req, res) => {
  res.status(200).json({
    status: 'success',
    message: 'Access granted to protected resources',
    data: {
      tenantId: req.apiKey.tenantId,
      keyPrefix: req.apiKey.keyPrefix,
      lastFour: req.apiKey.lastFour,
      rateLimitPerMinute: req.apiKey.rateLimitPerMinute
    }
  });
});

// Dashboard Analytics & Log Endpoints
router.get('/audit-logs', (req, res, next) => auditLogController.getLogs(req, res, next));
router.get('/audit-stats', (req, res, next) => auditLogController.getStats(req, res, next));

module.exports = router;
