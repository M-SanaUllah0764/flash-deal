# Flash Deal Cart Reservation & Checkout API

Backend API for flash-deal sales where users temporarily reserve limited stock in Redis (10-minute TTL) and finalize purchases at checkout. Built with **Node.js**, **Express**, **MongoDB**, and **Redis**.

**Repository:** https://github.com/M-SanaUllah0764/flash-deal

## Tech stack

| Layer | Choice | Why |
|-------|--------|-----|
| Runtime | Node.js 18+ | Async I/O for concurrent reservations |
| API | Express | Lightweight routing and middleware |
| Database | MongoDB (Mongoose) | Permanent product catalog, `soldStock`, and order records |
| Cache / locks | Redis (ioredis) | Atomic stock counters, reservation TTL, expiry events |
| Validation | express-validator | Request validation on all inputs |
| Docs | Swagger UI + Postman | API exploration and testing |
| Bonus | express-rate-limit | Basic abuse protection |

## Prerequisites

- Node.js 18+
- Docker (recommended) or local MongoDB + Redis

## Quick start

### 1. Start MongoDB and Redis

**Option A — Docker**

```bash
docker compose up -d
```

**Option B — Homebrew (macOS, no Docker)**

```bash
brew tap mongodb/brew
brew install mongodb/brew/mongodb-community@7.0 redis
brew services start mongodb/brew/mongodb-community@7.0
brew services start redis
redis-cli CONFIG SET notify-keyspace-events Ex
```

If you see `ECONNREFUSED 127.0.0.1:27017`, MongoDB is not running — run the `brew services start` command above (or `docker compose up -d`).

If you see `EADDRINUSE :::3000`, port 3000 is already in use (often a previous `npm start`). Stop it with `lsof -i :3000` then `kill <PID>`, or run `PORT=3001 npm start`.

Redis must have `notify-keyspace-events Ex` so TTL expirations trigger stock release (Docker Compose sets this automatically).

### 2. Install and run

```bash
cp .env.example .env
npm install
npm start
```

> **Security:** Copy `.env.example` to `.env` for local config. Never commit `.env` — it is listed in `.gitignore`. Only `.env.example` (placeholders, no secrets) is tracked in git.

- API index: `http://localhost:3000/api`
- Swagger: `http://localhost:3000/api/docs`
- Postman: import `postman/Flash-Deal-API.postman_collection.json`

### Development mode

```bash
npm run dev
```

## API endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api` | API info and endpoint list |
| `GET` | `/api/health` | Health check |
| `POST` | `/api/products` | Create product with initial stock |
| `GET` | `/api/products/:productId/status` | Total / reserved / available stock |
| `POST` | `/api/cart/reserve` | Reserve one product or multiple SKUs |
| `POST` | `/api/cart/checkout` | Finalize purchase for reservation IDs |
| `DELETE` | `/api/cart/reserve/:reservationId` | Cancel reservation (body: `{ "userId" }`) |

### Example: create product

```bash
curl -X POST http://localhost:3000/api/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Flash Headphones","sku":"FD-HP-001","totalStock":200,"price":49.99}'
```

### Example: reserve

```bash
curl -X POST http://localhost:3000/api/cart/reserve \
  -H "Content-Type: application/json" \
  -d '{"userId":"user-1","productId":"<PRODUCT_ID>","quantity":2}'
```

### Example: multi-SKU reserve (bonus)

```bash
curl -X POST http://localhost:3000/api/cart/reserve \
  -H "Content-Type: application/json" \
  -d '{"userId":"user-1","items":[{"sku":"FD-HP-001","quantity":1},{"sku":"FD-WATCH-002","quantity":1}]}'
```

If any item fails, earlier reservations in the same request are rolled back.

## Reservation lock logic

Stock is tracked in Redis per product:

- `product:{id}:available` — units free to reserve
- `product:{id}:reserved` — units held in active carts
- `reservation:{reservationId}` — hash with user, product, quantity, status
- `reservation:exp:{reservationId}:{productId}:{qty}:{userId}` — TTL marker (default **600s**)

**Reserve** runs a Lua script atomically:

1. Check `available >= quantity`
2. `DECRBY` available, `INCRBY` reserved
3. Create reservation hash + expiry marker with TTL

Parallel requests cannot oversell because the check and decrement happen in one atomic Redis script.

MongoDB stores `totalStock` and `soldStock`. On product creation, `available` in Redis is initialized to `totalStock`.

## Expiration

1. Each reservation gets an expiry marker key with TTL (`RESERVATION_TTL_SECONDS`, default 10 minutes).
2. The reservation hash has **no TTL** (so metadata survives until cleanup).
3. When the marker expires, Redis publishes a keyspace `expired` event.
4. The app subscribes to `__keyevent@0__:expired`, parses the marker key, and runs an idempotent Lua script to:
   - `DECRBY` reserved
   - `INCRBY` available
   - Delete the reservation hash
5. A `reservation:done:{id}` key prevents double-release if cancel/checkout races with expiry.

**Cancel** deletes both keys and returns stock immediately. **Checkout** removes the reservation from Redis (reserved → sold in MongoDB); `available` stays reduced because units were already deducted at reserve time.

## Project structure

```
src/
  config/          # env, MongoDB, Redis
  controllers/     # HTTP handlers only
  services/        # business logic
  models/          # Mongoose schemas
  redis/           # Lua scripts
  validators/      # express-validator rules
  middleware/      # errors, rate limit, validate
  routes/
  docs/swagger.js
```

## Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP port |
| `MONGODB_URI` | `mongodb://localhost:27017/flash-deal` | Mongo connection |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection |
| `RESERVATION_TTL_SECONDS` | `600` | Cart lock duration |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limit window |
| `RATE_LIMIT_MAX` | `100` | Max requests per window |

## Concurrency testing

You can simulate parallel reserves with:

```bash
# Replace PRODUCT_ID and run several times in parallel
for i in $(seq 1 20); do
  curl -s -X POST http://localhost:3000/api/cart/reserve \
    -H "Content-Type: application/json" \
    -d "{\"userId\":\"user-$i\",\"productId\":\"<PRODUCT_ID>\",\"quantity\":15}" &
done
wait
curl http://localhost:3000/api/products/<PRODUCT_ID>/status
```

`reservedStock + availableStock + soldStock` should remain consistent with `totalStock`.

## License

MIT
