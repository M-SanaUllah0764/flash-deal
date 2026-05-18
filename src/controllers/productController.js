const productService = require('../services/productService');

async function createProduct(req, res, next) {
  try {
    const product = await productService.createProduct(req.body);
    res.status(201).json({ success: true, data: product });
  } catch (err) {
    next(err);
  }
}

async function getProductStatus(req, res, next) {
  try {
    const status = await productService.getProductStatus(req.params.productId);
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
}

module.exports = { createProduct, getProductStatus };
