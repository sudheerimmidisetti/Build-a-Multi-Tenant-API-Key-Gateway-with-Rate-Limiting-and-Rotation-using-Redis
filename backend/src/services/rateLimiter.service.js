const redisClient = require('../config/redis');

class RateLimiterService {
  async checkRateLimit(apiKeyId, limitPerMinute) {
    const key = `rate_limit:${apiKeyId}`;
    const now = Date.now();
    const windowMs = 60 * 1000;
    const oldestAllowed = now - windowMs;

    // Use a unique member value to prevent overwrites in the sorted set
    const member = `${now}:${Math.random().toString(36).substring(2, 9)}`;

    try {
      const multi = redisClient.multi();
      multi.zRemRangeByScore(key, '-inf', String(oldestAllowed));
      multi.zAdd(key, { score: now, value: member });
      multi.zCard(key);
      multi.expire(key, 65);

      const results = await multi.exec();
      
      // Index 2 contains the ZCARD result (current size of set)
      const currentCount = results[2];
      const isAllowed = currentCount <= limitPerMinute;

      let retryAfter = 0;
      if (!isAllowed) {
        // Find oldest score in the set to determine when a spot opens up
        const oldest = await redisClient.zRangeWithScores(key, 0, 0);
        if (oldest && oldest.length > 0) {
          const oldestScore = oldest[0].score;
          const remainingMs = (oldestScore + windowMs) - now;
          retryAfter = Math.max(1, Math.ceil(remainingMs / 1000));
        } else {
          retryAfter = 60;
        }
      }

      return {
        isAllowed,
        currentCount,
        limitPerMinute,
        retryAfter,
      };
    } catch (err) {
      console.error('Redis Rate Limiting Error:', err.message);
      // Fail-open strategy to prevent Redis failures from blocking incoming gateway traffic
      return {
        isAllowed: true,
        currentCount: 0,
        limitPerMinute,
        retryAfter: 0,
      };
    }
  }
}

module.exports = new RateLimiterService();
