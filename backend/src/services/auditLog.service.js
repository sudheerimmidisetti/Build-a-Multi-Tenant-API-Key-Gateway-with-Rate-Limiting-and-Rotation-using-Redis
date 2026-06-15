const auditLogRepository = require('../repositories/auditLog.repository');

class AuditLogService {
  async logRequest(apiKeyId, endpoint, statusCode) {
    return auditLogRepository.create({ apiKeyId, endpoint, statusCode });
  }

  async getLogs(limit) {
    return auditLogRepository.findAll({ limit });
  }

  async getStats() {
    return auditLogRepository.getAggregatedStats();
  }
}

module.exports = new AuditLogService();
