const Redis = require('ioredis');
const config = require('./index');

let redis;
let redisSubscriber;

function createRedisClient(options = {}) {
  return new Redis(config.redisUrl, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    ...options,
  });
}

function getRedis() {
  if (!redis) {
    redis = createRedisClient();
  }
  return redis;
}

function getRedisSubscriber() {
  if (!redisSubscriber) {
    redisSubscriber = createRedisClient();
  }
  return redisSubscriber;
}

const KEYS = {
  available: (productId) => `product:${productId}:available`,
  reserved: (productId) => `product:${productId}:reserved`,
  reservation: (reservationId) => `reservation:${reservationId}`,
  expiryMarker: (reservationId, productId, quantity, userId) =>
    `reservation:exp:${reservationId}:${productId}:${quantity}:${userId}`,
  processed: (reservationId) => `reservation:done:${reservationId}`,
  userReservations: (userId) => `user:${userId}:reservation_ids`,
};

const EXPIRY_MARKER_PREFIX = 'reservation:exp:';

function parseExpiryMarkerKey(key) {
  if (!key.startsWith(EXPIRY_MARKER_PREFIX)) {
    return null;
  }
  const parts = key.slice(EXPIRY_MARKER_PREFIX.length).split(':');
  if (parts.length < 4) {
    return null;
  }
  const [reservationId, productId, quantity, ...userIdParts] = parts;
  return {
    reservationId,
    productId,
    quantity: parseInt(quantity, 10),
    userId: userIdParts.join(':'),
  };
}

module.exports = {
  getRedis,
  getRedisSubscriber,
  KEYS,
  EXPIRY_MARKER_PREFIX,
  parseExpiryMarkerKey,
};
