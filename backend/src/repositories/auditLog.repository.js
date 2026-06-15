const db = require('../config/db');

class AuditLogRepository {
  async create({ apiKeyId, endpoint, statusCode }) {
    const query = `
      INSERT INTO audit_logs (api_key_id, endpoint, status_code)
      VALUES ($1, $2, $3)
      RETURNING id, api_key_id as "apiKeyId", endpoint, status_code as "statusCode", timestamp
    `;
    const result = await db.query(query, [apiKeyId, endpoint, statusCode]);
    return result.rows[0];
  }

  async findAll({ limit = 100 } = {}) {
    const query = `
      SELECT al.id, al.api_key_id as "apiKeyId", al.endpoint, al.status_code as "statusCode", al.timestamp,
             ak.key_prefix as "keyPrefix", ak.last_four as "lastFour"
      FROM audit_logs al
      JOIN api_keys ak ON al.api_key_id = ak.id
      ORDER BY al.timestamp DESC
      LIMIT $1
    `;
    const result = await db.query(query, [limit]);
    return result.rows;
  }

  async getAggregatedStats() {
    const query = `
      SELECT 
        DATE_TRUNC('minute', timestamp) AS "time",
        status_code AS "statusCode",
        COUNT(*)::INTEGER AS "count"
      FROM audit_logs
      WHERE timestamp > NOW() - INTERVAL '1 hour'
      GROUP BY DATE_TRUNC('minute', timestamp), status_code
      ORDER BY "time" ASC
    `;
    const result = await db.query(query);
    return result.rows;
  }
}

module.exports = new AuditLogRepository();
