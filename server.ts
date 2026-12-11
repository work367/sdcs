import 'dotenv/config';
import { createExpressApp, createLogger } from './server/app.js';

async function main() {
  const PORT = Number(process.env.PORT) || 3000;
  const { app, logger } = await createExpressApp();
  const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info({ port: PORT, environment: process.env.NODE_ENV || 'development' }, 'LeadPulse21 server listening');
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown started');
    const force = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, 8000);
    force.unref();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  createLogger().error({ err }, 'Fatal server startup error');
  process.exit(1);
});
