const db = require('../config/db');

class TenantRepository {
  async findById(id) {
    const query = 'SELECT * FROM tenants WHERE id = $1';
    const result = await db.query(query, [id]);
    return result.rows[0];
  }

  async findAll() {
    const query = 'SELECT * FROM tenants ORDER BY id ASC';
    const result = await db.query(query);
    return result.rows;
  }
}

module.exports = new TenantRepository();
