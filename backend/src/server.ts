import { createApp } from './app.ts';
import { createDatabaseClient } from './config/database.ts';
import { env } from './config/env.ts';
import { logger } from './config/logger.ts';
import { seedDatabaseIfEmpty } from './db/seed.ts';
import { expireStalePendingBookings } from './jobs/expireBookings.ts';

async function bootstrap(): Promise<void> {
  const db = createDatabaseClient(env);
  await db.initSchema();
  await seedDatabaseIfEmpty(db, env.tenantId);

  const { app, auditService, notificationService } = createApp({ db, cfg: env });

  const server = app.listen(env.port, () => {
    logger.info('server_started', {
      port: env.port,
      env: env.nodeEnv,
      dbClient: db.client,
      tenantId: env.tenantId,
    });
  });

  // Periodic background expiry job for stale pending bookings (FR-BOOK-09)
  const expiryTimer = setInterval(() => {
    void expireStalePendingBookings(
      db,
      env.tenantId,
      env.bookingExpiryHours,
      auditService,
      notificationService
    ).catch((err) => {
      logger.error('booking_expiry_job_failed', {
        error: err instanceof Error ? err.message : 'Unknown error',
      });
    });
  }, 15 * 60 * 1000);
  expiryTimer.unref();

  const shutdown = async (signal: string) => {
    logger.info('server_shutting_down', { signal });
    clearInterval(expiryTimer);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('server_bootstrap_failed', {
    error: err instanceof Error ? err.message : 'Unknown error',
  });
  process.exit(1);
});
