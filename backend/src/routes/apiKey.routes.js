const express = require('express');
const apiKeyController = require('../controllers/apiKey.controller');

const router = express.Router();

router.post('/tenants/:tenantId/keys', (req, res, next) => apiKeyController.createKey(req, res, next));
router.get('/tenants/:tenantId/keys', (req, res, next) => apiKeyController.listKeys(req, res, next));

router.delete('/keys/:keyId', (req, res, next) => apiKeyController.revokeKey(req, res, next));
router.post('/keys/:keyId/rotate', (req, res, next) => apiKeyController.rotateKey(req, res, next));

module.exports = router;
