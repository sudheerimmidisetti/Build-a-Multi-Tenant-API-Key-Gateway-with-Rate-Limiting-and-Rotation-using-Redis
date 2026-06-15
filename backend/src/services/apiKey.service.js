const crypto = require('crypto');
const apiKeyRepository = require('../repositories/apiKey.repository');
const tenantRepository = require('../repositories/tenant.repository');

class ApiKeyService {
  generateKey() {
    const rawBytes = crypto.randomBytes(32).toString('base64url');
    const apiKey = `sk_live_${rawBytes}`;
    const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
    const lastFour = apiKey.slice(-4);
    const keyPrefix = 'sk_live_';
    return { apiKey, keyHash, lastFour, keyPrefix };
  }

  async createKey(tenantId, rateLimitPerMinute = 100, expiresAt = null) {
    const tenantExists = await tenantRepository.findById(tenantId);
    if (!tenantExists) {
      const err = new Error(`Tenant with ID ${tenantId} not found`);
      err.status = 404;
      throw err;
    }

    const { apiKey, keyHash, lastFour, keyPrefix } = this.generateKey();
    
    const keyRecord = await apiKeyRepository.create({
      tenantId,
      keyHash,
      keyPrefix,
      lastFour,
      rateLimitPerMinute,
      expiresAt,
    });

    return {
      apiKey,
      keyRecord: {
        id: keyRecord.id,
        lastFour: keyRecord.lastFour,
        rateLimitPerMinute: keyRecord.rateLimitPerMinute,
        isActive: keyRecord.isActive,
        expiresAt: keyRecord.expiresAt,
        createdAt: keyRecord.createdAt,
      }
    };
  }

  async listKeys(tenantId) {
    const tenantExists = await tenantRepository.findById(tenantId);
    if (!tenantExists) {
      const err = new Error(`Tenant with ID ${tenantId} not found`);
      err.status = 404;
      throw err;
    }

    const keys = await apiKeyRepository.findByTenantId(tenantId);
    return keys.map(k => ({
      id: k.id,
      maskedKey: `${k.keyPrefix}...${k.lastFour}`,
      createdAt: k.createdAt,
      isActive: k.isActive,
      expiresAt: k.expiresAt,
      rateLimitPerMinute: k.rateLimitPerMinute,
    }));
  }

  async revokeKey(keyId) {
    const key = await apiKeyRepository.findById(keyId);
    if (!key) {
      const err = new Error(`API Key with ID ${keyId} not found`);
      err.status = 404;
      throw err;
    }
    await apiKeyRepository.deactivate(keyId);
  }

  async rotateKey(keyId) {
    const oldKey = await apiKeyRepository.findById(keyId);
    if (!oldKey) {
      const err = new Error(`API Key with ID ${keyId} not found`);
      err.status = 404;
      throw err;
    }

    if (!oldKey.isActive) {
      const err = new Error(`Cannot rotate an inactive API key`);
      err.status = 400;
      throw err;
    }

    // Check if already expired
    if (oldKey.expiresAt && new Date(oldKey.expiresAt) <= new Date()) {
      const err = new Error(`Cannot rotate an expired API key`);
      err.status = 400;
      throw err;
    }

    // Create new key with same properties
    const { apiKey, keyHash, lastFour, keyPrefix } = this.generateKey();
    const newKeyRecord = await apiKeyRepository.create({
      tenantId: oldKey.tenantId,
      keyHash,
      keyPrefix,
      lastFour,
      rateLimitPerMinute: oldKey.rateLimitPerMinute,
      expiresAt: null,
    });

    // Set old key to expire in 1 minute
    const oneMinuteGrace = new Date(Date.now() + 60 * 1000);
    await apiKeyRepository.updateExpiresAt(oldKey.id, oneMinuteGrace);

    return {
      newApiKey: apiKey,
      keyRecord: {
        id: newKeyRecord.id,
        lastFour: newKeyRecord.lastFour,
        rateLimitPerMinute: newKeyRecord.rateLimitPerMinute,
        isActive: newKeyRecord.isActive,
        createdAt: newKeyRecord.createdAt,
      }
    };
  }

  async validateKey(apiKey) {
    const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex');
    const key = await apiKeyRepository.findByHash(keyHash);
    if (!key) return null;

    // Verify key status
    const now = new Date();
    const isExpired = key.expiresAt && new Date(key.expiresAt) <= now;
    if (!key.isActive || isExpired) {
      return null;
    }

    return key;
  }
}

module.exports = new ApiKeyService();
