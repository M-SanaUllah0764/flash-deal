/**
 * Atomic reserve: decrement available, increment reserved, store reservation hash + TTL expiry marker.
 * Returns 1 on success, 0 if insufficient stock.
 */
const RESERVE_SCRIPT = `
local availableKey = KEYS[1]
local reservedKey = KEYS[2]
local reservationKey = KEYS[3]
local userSetKey = KEYS[4]
local expiryMarkerKey = KEYS[5]

local quantity = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])
local userId = ARGV[3]
local productId = ARGV[4]

if redis.call('EXISTS', reservationKey) == 1 then
  return -1
end

local available = tonumber(redis.call('GET', availableKey) or '0')
if available < quantity then
  return 0
end

redis.call('DECRBY', availableKey, quantity)
redis.call('INCRBY', reservedKey, quantity)
redis.call('HSET', reservationKey,
  'userId', userId,
  'productId', productId,
  'quantity', quantity,
  'status', 'active'
)
redis.call('SET', expiryMarkerKey, '1', 'EX', ttl)
redis.call('SADD', userSetKey, reservationKey)
return 1
`;

/**
 * Release reserved stock (cancel). Idempotent if already released.
 */
const RELEASE_SCRIPT = `
local availableKey = KEYS[1]
local reservedKey = KEYS[2]
local reservationKey = KEYS[3]
local userSetKey = KEYS[4]
local expiryMarkerKey = KEYS[5]
local processedKey = KEYS[6]

if redis.call('EXISTS', processedKey) == 1 then
  return 0
end

if redis.call('EXISTS', reservationKey) == 0 then
  return 0
end

local status = redis.call('HGET', reservationKey, 'status')
if status ~= 'active' then
  return 0
end

local quantity = tonumber(redis.call('HGET', reservationKey, 'quantity') or '0')
redis.call('SET', processedKey, '1', 'EX', 86400)
redis.call('HSET', reservationKey, 'status', 'released')
redis.call('DEL', reservationKey)
redis.call('DEL', expiryMarkerKey)
redis.call('DECRBY', reservedKey, quantity)
redis.call('INCRBY', availableKey, quantity)
redis.call('SREM', userSetKey, reservationKey)
return quantity
`;

/**
 * Checkout reservation: consume reserved stock (permanent deduction happens in MongoDB).
 */
const CHECKOUT_RESERVATION_SCRIPT = `
local reservedKey = KEYS[1]
local reservationKey = KEYS[2]
local userSetKey = KEYS[3]
local expiryMarkerKey = KEYS[4]
local processedKey = KEYS[5]

if redis.call('EXISTS', processedKey) == 1 then
  return -2
end

if redis.call('EXISTS', reservationKey) == 0 then
  return -1
end

local status = redis.call('HGET', reservationKey, 'status')
if status ~= 'active' then
  return -2
end

local quantity = tonumber(redis.call('HGET', reservationKey, 'quantity') or '0')
redis.call('SET', processedKey, '1', 'EX', 86400)
redis.call('HSET', reservationKey, 'status', 'checked_out')
redis.call('DEL', reservationKey)
redis.call('DEL', expiryMarkerKey)
redis.call('DECRBY', reservedKey, quantity)
redis.call('SREM', userSetKey, reservationKey)
return quantity
`;

/**
 * Auto-release on TTL expiry (uses marker metadata; idempotent via processed key).
 */
const EXPIRE_RELEASE_SCRIPT = `
local availableKey = KEYS[1]
local reservedKey = KEYS[2]
local reservationKey = KEYS[3]
local userSetKey = KEYS[4]
local processedKey = KEYS[5]

local quantity = tonumber(ARGV[1])

if redis.call('EXISTS', processedKey) == 1 then
  return 0
end

redis.call('SET', processedKey, '1', 'EX', 86400)

if redis.call('EXISTS', reservationKey) == 1 then
  local status = redis.call('HGET', reservationKey, 'status')
  if status == 'active' then
    quantity = tonumber(redis.call('HGET', reservationKey, 'quantity') or quantity)
  end
  redis.call('DEL', reservationKey)
end

redis.call('DECRBY', reservedKey, quantity)
redis.call('INCRBY', availableKey, quantity)
redis.call('SREM', userSetKey, reservationKey)
return quantity
`;

module.exports = {
  RESERVE_SCRIPT,
  RELEASE_SCRIPT,
  CHECKOUT_RESERVATION_SCRIPT,
  EXPIRE_RELEASE_SCRIPT,
};
