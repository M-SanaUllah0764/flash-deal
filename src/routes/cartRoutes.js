const express = require('express');
const cartController = require('../controllers/cartController');
const {
  reserveRules,
  checkoutRules,
  cancelParams,
} = require('../validators/cartValidators');
const validate = require('../middleware/validate');

const router = express.Router();

router.post('/reserve', reserveRules, validate, cartController.reserve);
router.post('/checkout', checkoutRules, validate, cartController.checkout);
router.delete(
  '/reserve/:reservationId',
  cancelParams,
  validate,
  cartController.cancelReservation
);

module.exports = router;
