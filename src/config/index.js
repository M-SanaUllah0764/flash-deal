require('dotenv').config();

const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/flash-deal',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  reservationTtlSeconds: parseInt(process.env.RESERVATION_TTL_SECONDS || '600', 10),
  rateLimitWindowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  rateLimitMax: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
};

module.exports = config;
