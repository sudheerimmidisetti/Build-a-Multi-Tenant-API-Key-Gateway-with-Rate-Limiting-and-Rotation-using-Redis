const db = require('../config/db');

class ApiKeyRepository {
  async create({ tenantId, keyHash, keyPrefix, lastFour, rateLimitPerMinute, expiresAt }) {
    const query = `
      INSERT INTO api_keys (tenant_id, key_hash, key_prefix, last_four, rate_limit_per_minute, expires_at)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, tenant_id as "tenantId", key_prefix as "keyPrefix", last_four as "lastFour", rate_limit_per_minute as "rateLimitPerMinute", is_active as "isActive", expires_at as "expiresAt", created_at as "createdAt"
    `;
    const values = [tenantId, keyHash, keyPrefix, lastFour, rateLimitPerMinute, expiresAt || null];
    const result = await db.query(query, values);
    return result.rows[0];
  }

  async findByTenantId(tenantId) {
    const query = `
      SELECT id, tenant_id as "tenantId", key_prefix as "keyPrefix", last_four as "lastFour", rate_limit_per_minute as "rateLimitPerMinute", is_active as "isActive", expires_at as "expiresAt", created_at as "createdAt"
      FROM api_keys
      WHERE tenant_id = $1
      ORDER BY created_at DESC
    `;
    const result = await db.query(query, [tenantId]);
    return result.rows;
  }

  async findById(id) {
    const query = `
      SELECT id, tenant_id as "tenantId", key_hash as "keyHash", key_prefix as "keyPrefix", last_four as "lastFour", rate_limit_per_minute as "rateLimitPerMinute", is_active as "isActive", expires_at as "expiresAt", created_at as "createdAt"
      FROM api_keys
      WHERE id = $1
    `;
    const result = await db.query(query, [id]);
    return result.rows[0];
  }

  async findByHash(keyHash) {
    const query = `
      SELECT id, tenant_id as "tenantId", key_hash as "keyHash", key_prefix as "keyPrefix", last_four as "lastFour", rate_limit_per_minute as "rateLimitPerMinute", is_active as "isActive", expires_at as "expiresAt", created_at as "createdAt"
      FROM api_keys
      WHERE key_hash = $1
    `;
    const result = await db.query(query, [keyHash]);
    return result.rows[0];
  }

  async deactivate(id) {
    const query = `
      UPDATE api_keys
      SET is_active = FALSE
      WHERE id = $1
      RETURNING id, is_active as "isActive"
    `;
    const result = await db.query(query, [id]);
    return result.rows[0];
  }

  async updateExpiresAt(id, expiresAt) {
    const query = `
      UPDATE api_keys
      SET expires_at = $2
      WHERE id = $1
      RETURNING id, expires_at as "expiresAt"
    `;
    const result = await db.query(query, [id, expiresAt]);
    return result.rows[0];
  }
}

module.exports = new ApiKeyRepository();
