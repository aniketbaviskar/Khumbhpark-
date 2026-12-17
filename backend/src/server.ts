import { createApp } from './app.ts';
import { createDatabaseClient } from './config/database.ts';
import { loadEnv } from './config/env.ts';
import { logger } from './config/logger.ts';
import { DbInitStatus } from './controllers/healthController.ts';
import { seedDatabaseIfEmpty } from './db/seed.ts';
import { expireStalePendingBookings } from './jobs/expireBookings.ts';

async function bootstrap(): Promise<void> {
  const cfg = loadEnv();
  const db = createDatabaseClient(cfg);
  const dbStatus: DbInitStatus = { initialized: false, error: null };

  const { app, auditService, notificationService } = createApp({
    db,
    cfg,
    getDbStatus: () => dbStatus,
  });

  // Bind HTTP port immediately so Render health checks receive structured 200/503 JSON instead of 502
  const server = app.listen(cfg.port, '0.0.0.0', () => {
    logger.info('server_started', {
      host: '0.0.0.0',
      port: cfg.port,
      nodeVersion: process.version,
      env: cfg.nodeEnv,
      dbClient: db.client,
      tenantId: cfg.tenantId,
    });
  });

  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const initDatabaseWithRetry = async (): Promise<void> => {
    try {
      logger.info('db_init_started', { dbClient: db.client, tenantId: cfg.tenantId });
      await db.initSchema();
      await seedDatabaseIfEmpty(db, cfg.tenantId);
      dbStatus.initialized = true;
      dbStatus.error = null;
      logger.info('db_init_succeeded', { dbClient: db.client, tenantId: cfg.tenantId });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown database initialization error';
      dbStatus.initialized = false;
      dbStatus.error = message;
      logger.error('db_init_failed', { dbClient: db.client, error: message });
      retryTimer = setTimeout(() => {
        void initDatabaseWithRetry();
      }, 15_000);
      retryTimer.unref();
    }
  };

  void initDatabaseWithRetry();

  // Periodic background expiry job for stale pending bookings (FR-BOOK-09)
  const expiryTimer = setInterval(() => {
    if (!dbStatus.initialized) return;
    void expireStalePendingBookings(
      db,
      cfg.tenantId,
      cfg.bookingExpiryHours,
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
    if (retryTimer) clearTimeout(retryTimer);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: 'error',
      message: 'server_bootstrap_failed',
      error: err instanceof Error ? err.message : 'Unknown error',
    })
  );
  process.exit(1);
});
