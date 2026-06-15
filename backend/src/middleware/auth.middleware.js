const apiKeyService = require('../services/apiKey.service');
const rateLimiterService = require('../services/rateLimiter.service');
const auditLogService = require('../services/auditLog.service');

const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authorization header is missing or format is invalid. Use Bearer <apiKey>'
    });
  }

  const apiKey = authHeader.substring(7).trim();

  try {
    const keyRecord = await apiKeyService.validateKey(apiKey);
    if (!keyRecord) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid, inactive, or expired API key'
      });
    }

    // Check rate limit manually via Redis Sorted Sets
    const rateLimit = await rateLimiterService.checkRateLimit(keyRecord.id, keyRecord.rateLimitPerMinute);

    // Register clean response hook to audit log the request regardless of final status code
    res.on('finish', async () => {
      try {
        await auditLogService.logRequest(keyRecord.id, req.originalUrl || req.url, res.statusCode);
      } catch (logErr) {
        console.error(`Audit logging failed for key ${keyRecord.id}:`, logErr.message);
      }
    });

    if (!rateLimit.isAllowed) {
      res.set('Retry-After', String(rateLimit.retryAfter));
      return res.status(429).json({
        error: 'Too Many Requests',
        message: `Rate limit of ${keyRecord.rateLimitPerMinute} requests per minute exceeded.`,
        retryAfter: rateLimit.retryAfter
      });
    }

    // Attach key details to request
    req.apiKey = keyRecord;
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = authenticate;
