const auditLogService = require('../services/auditLog.service');

class AuditLogController {
  async getLogs(req, res, next) {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit, 10) : 100;
      const logs = await auditLogService.getLogs(limit);
      return res.json(logs);
    } catch (err) {
      next(err);
    }
  }

  async getStats(req, res, next) {
    try {
      const stats = await auditLogService.getStats();
      return res.json(stats);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new AuditLogController();
