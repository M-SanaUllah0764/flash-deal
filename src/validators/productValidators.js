const { body, param } = require('express-validator');

const createProductRules = [
  body('name').trim().notEmpty().withMessage('name is required'),
  body('sku').trim().notEmpty().withMessage('sku is required'),
  body('totalStock').isInt({ min: 0 }).withMessage('totalStock must be a non-negative integer'),
  body('price').isFloat({ min: 0 }).withMessage('price must be a non-negative number'),
];

const productIdParam = [
  param('productId').isMongoId().withMessage('productId must be a valid MongoDB ObjectId'),
];

module.exports = { createProductRules, productIdParam };
