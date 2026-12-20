import { createApp } from './src/app.js';
import { loadConfig } from './src/config.js';
import { adminLockReason } from './src/auth.js';

const config = loadConfig();
const app = createApp(config);
const host = process.env.HOST || '0.0.0.0';
const server = app.listen(config.port, host, () => {
  console.log(`Top Fence giveaway running at http://${host}:${config.port}`);
  const reason = adminLockReason(config);
  if (reason === 'unset') console.warn('ADMIN_PASSWORD is not set. /admin is locked.');
  if (reason === 'short') console.warn('ADMIN_PASSWORD must be at least 12 characters. /admin is locked.');
});

function shutdown() {
  server.close(() => {
    app.locals.close?.();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
