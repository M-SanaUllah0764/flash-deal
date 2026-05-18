const express = require('express');
const productRoutes = require('./productRoutes');
const cartRoutes = require('./cartRoutes');

const router = express.Router();

router.get('/', (_req, res) => {
  res.json({
    success: true,
    name: 'Flash Deal Cart Reservation API',
    version: '1.0.0',
    docs: '/api/docs',
    endpoints: {
      health: 'GET /api/health',
      createProduct: 'POST /api/products',
      productStatus: 'GET /api/products/:productId/status',
      reserve: 'POST /api/cart/reserve',
      checkout: 'POST /api/cart/checkout',
      cancelReservation: 'DELETE /api/cart/reserve/:reservationId',
    },
  });
});

router.get('/health', (_req, res) => {
  res.json({ success: true, message: 'Flash Deal API is running' });
});

router.use('/products', productRoutes);
router.use('/cart', cartRoutes);

module.exports = router;
