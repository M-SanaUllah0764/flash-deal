const Product = require('../models/Product');
const { getRedis, KEYS } = require('../config/redis');
const AppError = require('../errors/AppError');

async function createProduct({ name, sku, totalStock, price }) {
  const normalizedSku = sku.toUpperCase();
  const existing = await Product.findOne({ sku: normalizedSku });
  if (existing) {
    throw new AppError(`Product with SKU ${normalizedSku} already exists`, 409, 'SKU_EXISTS');
  }

  const product = await Product.create({
    name,
    sku: normalizedSku,
    totalStock,
    soldStock: 0,
    price,
  });

  const redis = getRedis();
  await redis.set(KEYS.available(product._id.toString()), totalStock);

  return product;
}

async function getProductById(productId) {
  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }
  return product;
}

async function getProductBySku(sku) {
  const product = await Product.findOne({ sku: sku.toUpperCase() });
  if (!product) {
    throw new AppError(`Product with SKU ${sku} not found`, 404, 'PRODUCT_NOT_FOUND');
  }
  return product;
}

async function getProductStatus(productId) {
  const product = await getProductById(productId);
  const id = product._id.toString();
  const redis = getRedis();

  const [availableStr, reservedStr] = await redis.mget(
    KEYS.available(id),
    KEYS.reserved(id)
  );

  let available = parseInt(availableStr || '0', 10);
  const reserved = parseInt(reservedStr || '0', 10);

  if (availableStr === null) {
    available = product.permanentAvailable;
    await redis.set(KEYS.available(id), available);
    if (reservedStr === null) {
      await redis.set(KEYS.reserved(id), 0);
    }
  }

  return {
    productId: id,
    sku: product.sku,
    name: product.name,
    totalStock: product.totalStock,
    soldStock: product.soldStock,
    reservedStock: reserved,
    availableStock: available,
    reservationTtlSeconds: parseInt(process.env.RESERVATION_TTL_SECONDS || '600', 10),
  };
}

async function syncAvailableFromDb(product) {
  const id = product._id.toString();
  const redis = getRedis();
  const reserved = parseInt((await redis.get(KEYS.reserved(id))) || '0', 10);
  const available = product.totalStock - product.soldStock - reserved;
  await redis.set(KEYS.available(id), Math.max(0, available));
  return available;
}

module.exports = {
  createProduct,
  getProductById,
  getProductBySku,
  getProductStatus,
  syncAvailableFromDb,
};
