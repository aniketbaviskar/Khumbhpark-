import { createDatabaseClient } from '../config/database.ts';
import { env } from '../config/env.ts';
import { logger } from '../config/logger.ts';
import { seedDatabaseIfEmpty } from './seed.ts';

async function runSeed(): Promise<void> {
  const db = createDatabaseClient(env);
  try {
    await db.initSchema();
    await seedDatabaseIfEmpty(db, env.tenantId, {
      demoPassword: process.env.SEED_DEMO_PASSWORD,
      updateDemoPasswords: Boolean(process.env.SEED_DEMO_PASSWORD),
    });
    logger.info('database_seeded', {
      dbClient: db.client,
      tenantId: env.tenantId,
      dbPath: db.client === 'sqlite' ? env.dbPath : undefined,
      mongoDb: db.client === 'mongodb' ? env.mongodbDbName : undefined,
    });
  } finally {
    await db.close();
  }
}

runSeed().catch((err) => {
  logger.error('database_seed_failed', {
    error: err instanceof Error ? err.message : 'Unknown error',
  });
  process.exit(1);
});
