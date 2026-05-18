const app = require('./app');
const config = require('./config');
const { connectDatabase } = require('./config/database');
const { getRedis } = require('./config/redis');
const {
  enableKeyspaceNotifications,
  startExpiryListener,
} = require('./services/expiryListener');

async function start() {
  await connectDatabase();
  getRedis();
  await enableKeyspaceNotifications();
  startExpiryListener();

  app.listen(config.port, () => {
    console.log(`Server listening on http://localhost:${config.port}`);
    console.log(`Swagger UI: http://localhost:${config.port}/api/docs`);
  });
}

start().catch((err) => {
  console.error('Failed to start server', err);
  process.exit(1);
});
