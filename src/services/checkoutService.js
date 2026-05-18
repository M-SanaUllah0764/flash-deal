const mongoose = require('mongoose');
const Product = require('../models/Product');
const Order = require('../models/Order');
const { getRedis, KEYS } = require('../config/redis');
const reservationService = require('./reservationService');
const productService = require('./productService');
const AppError = require('../errors/AppError');

async function compensateAvailableStock(finalized) {
  const redis = getRedis();
  for (const item of finalized) {
    await redis.incrby(KEYS.available(item.productId), item.quantity);
  }
}

async function checkout({ userId, reservationIds }) {
  if (!reservationIds || reservationIds.length === 0) {
    throw new AppError('At least one reservationId is required', 400, 'VALIDATION_ERROR');
  }

  const finalized = [];
  const orderItems = [];
  let totalAmount = 0;

  try {
    for (const reservationId of reservationIds) {
      const result = await reservationService.finalizeReservationCheckout({
        userId,
        reservationId,
      });

      const product = await productService.getProductById(result.productId);
      const lineTotal = product.price * result.quantity;
      totalAmount += lineTotal;

      finalized.push({
        reservationId,
        productId: result.productId,
        quantity: result.quantity,
      });

      orderItems.push({
        productId: product._id,
        sku: product.sku,
        name: product.name,
        quantity: result.quantity,
        unitPrice: product.price,
        lineTotal,
      });
    }

    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      for (const item of finalized) {
        const updated = await Product.findOneAndUpdate(
          {
            _id: item.productId,
            $expr: {
              $lte: [{ $add: ['$soldStock', item.quantity] }, '$totalStock'],
            },
          },
          { $inc: { soldStock: item.quantity } },
          { new: true, session }
        );

        if (!updated) {
          throw new AppError(
            'Permanent stock limit exceeded during checkout',
            409,
            'STOCK_EXCEEDED'
          );
        }
      }

      const order = await Order.create(
        [
          {
            userId,
            items: orderItems,
            totalAmount,
            status: 'completed',
            reservationIds,
          },
        ],
        { session }
      );

      await session.commitTransaction();

      return {
        orderId: order[0]._id,
        userId,
        items: orderItems,
        totalAmount,
        message: 'Checkout completed successfully',
      };
    } catch (dbErr) {
      await session.abortTransaction();
      await compensateAvailableStock(finalized);
      throw dbErr;
    } finally {
      session.endSession();
    }
  } catch (err) {
    throw err;
  }
}

module.exports = { checkout };
