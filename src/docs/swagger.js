const swaggerDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Flash Deal Cart Reservation API',
    version: '1.0.0',
    description:
      'Reserve limited-stock products during flash sales with Redis TTL locks and MongoDB order persistence.',
  },
  servers: [{ url: 'http://localhost:3000/api' }],
  paths: {
    '/health': {
      get: {
        summary: 'Health check',
        responses: { 200: { description: 'OK' } },
      },
    },
    '/products': {
      post: {
        summary: 'Create product with initial stock',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'sku', 'totalStock', 'price'],
                properties: {
                  name: { type: 'string', example: 'Flash Deal Headphones' },
                  sku: { type: 'string', example: 'FD-HP-001' },
                  totalStock: { type: 'integer', example: 200 },
                  price: { type: 'number', example: 49.99 },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Product created' } },
      },
    },
    '/products/{productId}/status': {
      get: {
        summary: 'Product stock status',
        parameters: [
          {
            name: 'productId',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        ],
        responses: { 200: { description: 'Stock breakdown' } },
      },
    },
    '/cart/reserve': {
      post: {
        summary: 'Reserve product(s) to cart (10 min TTL)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                oneOf: [
                  {
                    type: 'object',
                    required: ['userId', 'productId', 'quantity'],
                    properties: {
                      userId: { type: 'string', example: 'user-123' },
                      productId: { type: 'string' },
                      quantity: { type: 'integer', example: 2 },
                    },
                  },
                  {
                    type: 'object',
                    required: ['userId', 'items'],
                    properties: {
                      userId: { type: 'string', example: 'user-123' },
                      items: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            sku: { type: 'string', example: 'FD-HP-001' },
                            quantity: { type: 'integer', example: 1 },
                          },
                        },
                      },
                    },
                  },
                ],
              },
            },
          },
        },
        responses: { 201: { description: 'Reservation created' } },
      },
    },
    '/cart/checkout': {
      post: {
        summary: 'Finalize checkout for reservations',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['userId', 'reservationIds'],
                properties: {
                  userId: { type: 'string', example: 'user-123' },
                  reservationIds: {
                    type: 'array',
                    items: { type: 'string', format: 'uuid' },
                  },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Order completed' } },
      },
    },
    '/cart/reserve/{reservationId}': {
      delete: {
        summary: 'Cancel reservation before expiry',
        parameters: [
          {
            name: 'reservationId',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['userId'],
                properties: { userId: { type: 'string' } },
              },
            },
          },
        },
        responses: { 200: { description: 'Reservation cancelled' } },
      },
    },
  },
};

module.exports = swaggerDocument;
