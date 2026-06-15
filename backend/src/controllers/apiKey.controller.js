const apiKeyService = require('../services/apiKey.service');

class ApiKeyController {
  async createKey(req, res, next) {
    try {
      const tenantId = parseInt(req.params.tenantId, 10);
      if (isNaN(tenantId)) {
        return res.status(400).json({
          error: 'ValidationError',
          message: 'Tenant ID must be a valid integer'
        });
      }

      const rateLimitPerMinute = req.body.rateLimitPerMinute !== undefined 
        ? parseInt(req.body.rateLimitPerMinute, 10) 
        : 100;

      if (isNaN(rateLimitPerMinute) || rateLimitPerMinute <= 0) {
        return res.status(400).json({
          error: 'ValidationError',
          message: 'rateLimitPerMinute must be a positive integer'
        });
      }

      const result = await apiKeyService.createKey(tenantId, rateLimitPerMinute);
      
      return res.status(201).json({
        apiKey: result.apiKey,
        keyRecord: {
          id: result.keyRecord.id,
          lastFour: result.keyRecord.lastFour,
          rateLimitPerMinute: result.keyRecord.rateLimitPerMinute
        }
      });
    } catch (err) {
      next(err);
    }
  }

  async listKeys(req, res, next) {
    try {
      const tenantId = parseInt(req.params.tenantId, 10);
      if (isNaN(tenantId)) {
        return res.status(400).json({
          error: 'ValidationError',
          message: 'Tenant ID must be a valid integer'
        });
      }

      const keys = await apiKeyService.listKeys(tenantId);
      return res.json(keys);
    } catch (err) {
      next(err);
    }
  }

  async revokeKey(req, res, next) {
    try {
      const keyId = parseInt(req.params.keyId, 10);
      if (isNaN(keyId)) {
        return res.status(400).json({
          error: 'ValidationError',
          message: 'Key ID must be a valid integer'
        });
      }

      await apiKeyService.revokeKey(keyId);
      return res.status(204).end();
    } catch (err) {
      next(err);
    }
  }

  async rotateKey(req, res, next) {
    try {
      const keyId = parseInt(req.params.keyId, 10);
      if (isNaN(keyId)) {
        return res.status(400).json({
          error: 'ValidationError',
          message: 'Key ID must be a valid integer'
        });
      }

      const result = await apiKeyService.rotateKey(keyId);
      return res.status(200).json({
        newApiKey: result.newApiKey
      });
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new ApiKeyController();
