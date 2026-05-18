const express = require('express');
const productController = require('../controllers/productController');
const { createProductRules, productIdParam } = require('../validators/productValidators');
const validate = require('../middleware/validate');

const router = express.Router();

router.post('/', createProductRules, validate, productController.createProduct);
router.get('/:productId/status', productIdParam, validate, productController.getProductStatus);

module.exports = router;
