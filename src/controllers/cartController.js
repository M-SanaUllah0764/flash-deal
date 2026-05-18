const reservationService = require('../services/reservationService');
const checkoutService = require('../services/checkoutService');

async function reserve(req, res, next) {
  try {
    const { userId, productId, quantity, items } = req.body;

    if (items && items.length > 0) {
      const result = await reservationService.reserveMultiple({ userId, items });
      return res.status(201).json({ success: true, data: result });
    }

    const reservation = await reservationService.reserveProduct({
      userId,
      productId,
      quantity,
    });
    return res.status(201).json({ success: true, data: reservation });
  } catch (err) {
    next(err);
  }
}

async function checkout(req, res, next) {
  try {
    const result = await checkoutService.checkout(req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

async function cancelReservation(req, res, next) {
  try {
    const result = await reservationService.cancelReservation({
      userId: req.body.userId,
      reservationId: req.params.reservationId,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

module.exports = { reserve, checkout, cancelReservation };
