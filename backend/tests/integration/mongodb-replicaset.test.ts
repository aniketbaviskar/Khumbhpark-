import assert from 'node:assert/strict';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../../src/app.ts';
import { createDatabaseClient, DatabaseClient } from '../../src/config/database.ts';
import { EnvConfig } from '../../src/config/env.ts';
import { DEFAULT_TENANT_ID } from '../../src/constants/index.ts';
import { MIGRATION_RECORDS } from '../../src/db/migrations.ts';
import { seedDatabaseIfEmpty } from '../../src/db/seed.ts';
import { TestClient } from '../fixtures/testApp.ts';

const MONGODB_TEST_URI = process.env.MONGODB_TEST_URI || '';

describe(
  'Integration: Optional MongoDB Replica-Set Concurrency & Transactions',
  { skip: !MONGODB_TEST_URI },
  () => {
    const testDbName = `kumbhpark_test_${Date.now()}`;
    let dbA: DatabaseClient;
    let dbB: DatabaseClient;
    let serverA: http.Server;
    let serverB: http.Server;
    let baseUrlA: string;
    let baseUrlB: string;

    const makeCfg = (): EnvConfig => ({
      nodeEnv: 'test',
      port: 0,
      appUrl: 'http://localhost:3000',
      corsOrigins: ['http://localhost:3000'],
      tenantId: DEFAULT_TENANT_ID,
      sessionSecret: 'test-session-secret-with-at-least-32-characters',
      sessionIdleTimeoutMs: 30 * 60 * 1000,
      dbClient: 'mongodb',
      dbPath: '',
      dbHost: '127.0.0.1',
      dbPort: 3306,
      dbUser: 'test',
      dbPassword: '',
      dbName: 'kumbhpark_test',
      dbSsl: false,
      mongodbUri: MONGODB_TEST_URI,
      mongodbDbName: testDbName,
      bookingExpiryHours: 24,
      emailProvider: 'disabled',
      emailWebhookUrl: '',
      emailApiKey: '',
    });

    before(async () => {
      const cfg = makeCfg();
      dbA = createDatabaseClient(cfg);
      dbB = createDatabaseClient(cfg);

      await dbA.initSchema();
      await dbB.initSchema();
      await seedDatabaseIfEmpty(dbA, cfg.tenantId);

      const appA = createApp({ db: dbA, cfg }).app;
      const appB = createApp({ db: dbB, cfg }).app;

      serverA = await new Promise((resolve) => {
        const s = appA.listen(0, '127.0.0.1', () => resolve(s));
      });
      serverB = await new Promise((resolve) => {
        const s = appB.listen(0, '127.0.0.1', () => resolve(s));
      });

      baseUrlA = `http://127.0.0.1:${(serverA.address() as AddressInfo).port}`;
      baseUrlB = `http://127.0.0.1:${(serverB.address() as AddressInfo).port}`;
    });

    after(async () => {
      await new Promise<void>((resolve) => serverA?.close(() => resolve()) || resolve());
      await new Promise<void>((resolve) => serverB?.close(() => resolve()) || resolve());
      if (dbA?.mongo) {
        await dbA.mongo.db.dropDatabase();
      }
      await dbA?.close();
      await dbB?.close();
    });

    it('records all migrations idempotently and excludes _txLock from owner/admin API responses', async () => {
      const migrations = await dbA.mongo!.db.collection('schema_migrations').find({}).toArray();
      assert.equal(migrations.length, MIGRATION_RECORDS.length);

      const ownerClient = new TestClient(baseUrlA);
      await ownerClient.json('POST', '/api/v1/auth/demo-login', { role: 'owner' });
      const ownerListings = await ownerClient.json<{ data: { listings: Array<Record<string, unknown>> } }>(
        'GET',
        '/api/v1/owner/listings'
      );
      assert.equal(ownerListings.status, 200);
      for (const l of ownerListings.body.data.listings) {
        assert.equal('_txLock' in l, false, '_txLock must not be exposed to owner');
      }

      const adminClient = new TestClient(baseUrlB);
      await adminClient.json('POST', '/api/v1/auth/demo-login', { role: 'admin' });
      const adminListings = await adminClient.json<{ data: { listings: Array<Record<string, unknown>> } }>(
        'GET',
        '/api/v1/admin/listings'
      );
      assert.equal(adminListings.status, 200);
      for (const l of adminListings.body.data.listings) {
        assert.equal('_txLock' in l, false, '_txLock must not be exposed to admin');
      }
    });

    it('enforces capacity=3 across two independent database connections and rolls back failed attempts', async () => {
      const clientA = new TestClient(baseUrlA);
      const clientB = new TestClient(baseUrlB);
      await clientA.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });
      await clientB.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

      const attempts = Array.from({ length: 20 }, (_, i) => {
        const client = i % 2 === 0 ? clientA : clientB;
        return client.json('POST', '/api/v1/bookings', {
          parkingId: 'space-1',
          date: '2027-09-18',
          startTime: '09:00',
          endTime: '13:00',
          vehicleNumber: `MH 15 MR${String(i).padStart(2, '0')}`,
          idempotencyKey: `mongo-rs-${i}-${Date.now()}`,
        });
      });

      const results = await Promise.all(attempts);
      const created = results.filter((r) => r.status === 201);
      const conflicts = results.filter((r) => r.status === 409);

      assert.equal(created.length, 3, 'Exactly 3 bookings should succeed across both instances');
      assert.equal(conflicts.length, 17, '17 concurrent attempts must roll back with 409 Conflict');
    });
  }
);
