const { getRedisSubscriber, EXPIRY_MARKER_PREFIX } = require('../config/redis');
const reservationService = require('./reservationService');

async function enableKeyspaceNotifications() {
  const redis = getRedisSubscriber();
  try {
    await redis.config('SET', 'notify-keyspace-events', 'Ex');
  } catch (err) {
    console.warn(
      'Could not set notify-keyspace-events (may need Redis admin). Ensure Redis has: notify-keyspace-events Ex'
    );
  }
}

function startExpiryListener() {
  const subscriber = getRedisSubscriber();

  subscriber.on('pmessage', async (_pattern, _channel, expiredKey) => {
    if (!expiredKey.startsWith(EXPIRY_MARKER_PREFIX)) {
      return;
    }

    try {
      await reservationService.releaseExpiredByMarker(expiredKey);
    } catch (err) {
      console.error('Failed to process expired reservation', expiredKey, err.message);
    }
  });

  subscriber.psubscribe('__keyevent@0__:expired', (err) => {
    if (err) {
      console.error('Failed to subscribe to Redis expiry events', err);
      return;
    }
    console.log('Listening for reservation TTL expirations');
  });
}

module.exports = { enableKeyspaceNotifications, startExpiryListener };
