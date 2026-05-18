const { v4: uuidv4 } = require('uuid');
const { getRedis, KEYS } = require('../config/redis');
const config = require('../config');
const {
  RESERVE_SCRIPT,
  RELEASE_SCRIPT,
  CHECKOUT_RESERVATION_SCRIPT,
  EXPIRE_RELEASE_SCRIPT,
} = require('../redis/scripts');
const productService = require('./productService');
const AppError = require('../errors/AppError');

function userReservationsKey(userId) {
  return KEYS.userReservations(userId);
}

function buildExpiryMarker(reservationId, productId, quantity, userId) {
  return KEYS.expiryMarker(reservationId, productId, quantity, userId);
}

async function reserveProduct({ userId, productId, quantity }) {
  const product = await productService.getProductById(productId);
  const id = product._id.toString();
  const redis = getRedis();

  const availableExists = await redis.exists(KEYS.available(id));
  if (!availableExists) {
    await productService.syncAvailableFromDb(product);
  }

  const reservationId = uuidv4();
  const reservationKey = KEYS.reservation(reservationId);
  const expiryMarkerKey = buildExpiryMarker(reservationId, id, quantity, userId);

  const result = await redis.eval(
    RESERVE_SCRIPT,
    5,
    KEYS.available(id),
    KEYS.reserved(id),
    reservationKey,
    userReservationsKey(userId),
    expiryMarkerKey,
    quantity,
    config.reservationTtlSeconds,
    userId,
    id
  );

  if (result === 0) {
    throw new AppError('Insufficient stock available', 409, 'INSUFFICIENT_STOCK');
  }

  const expiresAt = new Date(Date.now() + config.reservationTtlSeconds * 1000);

  return {
    reservationId,
    userId,
    productId: id,
    sku: product.sku,
    productName: product.name,
    quantity,
    unitPrice: product.price,
    expiresAt,
    ttlSeconds: config.reservationTtlSeconds,
  };
}

async function reserveMultiple({ userId, items }) {
  const reservations = [];
  const completed = [];

  try {
    for (const item of items) {
      const product = await productService.getProductBySku(item.sku);
      const reservation = await reserveProduct({
        userId,
        productId: product._id.toString(),
        quantity: item.quantity,
      });
      reservations.push(reservation);
      completed.push(reservation.reservationId);
    }
    return { reservations };
  } catch (err) {
    for (const reservationId of completed) {
      try {
        await cancelReservation({ userId, reservationId });
      } catch (rollbackErr) {
        console.error('Rollback failed for reservation', reservationId, rollbackErr.message);
      }
    }
    throw err;
  }
}

async function cancelReservation({ userId, reservationId }) {
  const redis = getRedis();
  const reservationKey = KEYS.reservation(reservationId);

  const meta = await redis.hgetall(reservationKey);
  if (!meta || !meta.productId) {
    throw new AppError('Reservation not found or already expired', 404, 'RESERVATION_NOT_FOUND');
  }

  if (meta.userId !== userId) {
    throw new AppError('Reservation does not belong to this user', 403, 'FORBIDDEN');
  }

  const expiryMarkerKey = buildExpiryMarker(
    reservationId,
    meta.productId,
    meta.quantity,
    userId
  );

  const released = await redis.eval(
    RELEASE_SCRIPT,
    6,
    KEYS.available(meta.productId),
    KEYS.reserved(meta.productId),
    reservationKey,
    userReservationsKey(userId),
    expiryMarkerKey,
    KEYS.processed(reservationId)
  );

  if (released === 0) {
    throw new AppError('Reservation is no longer active', 409, 'RESERVATION_INACTIVE');
  }

  return {
    reservationId,
    productId: meta.productId,
    quantityReleased: released,
    message: 'Reservation cancelled and stock returned',
  };
}

async function finalizeReservationCheckout({ userId, reservationId }) {
  const redis = getRedis();
  const reservationKey = KEYS.reservation(reservationId);
  const meta = await redis.hgetall(reservationKey);

  if (!meta || !meta.productId) {
    throw new AppError('Reservation not found or expired', 404, 'RESERVATION_NOT_FOUND');
  }

  if (meta.userId !== userId) {
    throw new AppError('Reservation does not belong to this user', 403, 'FORBIDDEN');
  }

  const expiryMarkerKey = buildExpiryMarker(
    reservationId,
    meta.productId,
    meta.quantity,
    userId
  );

  const quantity = await redis.eval(
    CHECKOUT_RESERVATION_SCRIPT,
    5,
    KEYS.reserved(meta.productId),
    reservationKey,
    userReservationsKey(userId),
    expiryMarkerKey,
    KEYS.processed(reservationId)
  );

  if (quantity === -1) {
    throw new AppError('Reservation not found or expired', 404, 'RESERVATION_NOT_FOUND');
  }
  if (quantity === -2) {
    throw new AppError('Reservation is no longer active', 409, 'RESERVATION_INACTIVE');
  }

  return {
    productId: meta.productId,
    quantity: parseInt(quantity, 10),
  };
}

async function releaseExpiredByMarker(expiredKey) {
  const { parseExpiryMarkerKey } = require('../config/redis');
  const parsed = parseExpiryMarkerKey(expiredKey);
  if (!parsed) {
    return null;
  }

  const redis = getRedis();
  const reservationKey = KEYS.reservation(parsed.reservationId);

  const released = await redis.eval(
    EXPIRE_RELEASE_SCRIPT,
    5,
    KEYS.available(parsed.productId),
    KEYS.reserved(parsed.productId),
    reservationKey,
    userReservationsKey(parsed.userId),
    KEYS.processed(parsed.reservationId),
    parsed.quantity
  );

  if (released > 0) {
    console.log(
      `Auto-released reservation ${parsed.reservationId}: ${released} units for product ${parsed.productId}`
    );
  }

  return released;
}

module.exports = {
  reserveProduct,
  reserveMultiple,
  cancelReservation,
  finalizeReservationCheckout,
  releaseExpiredByMarker,
};
