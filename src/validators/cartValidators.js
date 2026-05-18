const { body, param } = require('express-validator');

const reserveRules = [
  body('userId').trim().notEmpty().withMessage('userId is required'),
  body('productId').optional().isMongoId().withMessage('productId must be a valid MongoDB ObjectId'),
  body('quantity')
    .optional()
    .isInt({ min: 1 })
    .withMessage('quantity must be a positive integer'),
  body('items')
    .optional()
    .isArray({ min: 1 })
    .withMessage('items must be a non-empty array'),
  body('items.*.sku').optional().trim().notEmpty().withMessage('each item must have a sku'),
  body('items.*.quantity')
    .optional()
    .isInt({ min: 1 })
    .withMessage('each item quantity must be a positive integer'),
  body().custom((value) => {
    const hasSingle = value.productId && value.quantity;
    const hasMulti = Array.isArray(value.items) && value.items.length > 0;
    if (!hasSingle && !hasMulti) {
      throw new Error('Provide either productId+quantity or items array');
    }
    if (hasSingle && hasMulti) {
      throw new Error('Use either productId+quantity or items, not both');
    }
    return true;
  }),
];

const checkoutRules = [
  body('userId').trim().notEmpty().withMessage('userId is required'),
  body('reservationIds')
    .isArray({ min: 1 })
    .withMessage('reservationIds must be a non-empty array'),
  body('reservationIds.*').isUUID().withMessage('each reservationId must be a valid UUID'),
];

const cancelParams = [
  param('reservationId').isUUID().withMessage('reservationId must be a valid UUID'),
  body('userId').trim().notEmpty().withMessage('userId is required'),
];

module.exports = { reserveRules, checkoutRules, cancelParams };
