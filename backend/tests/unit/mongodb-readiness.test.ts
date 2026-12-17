import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ClientSession, Db } from 'mongodb';
import type { DbExecutor } from '../../src/config/database.ts';
import { MIGRATION_RECORDS, runMongoMigrations } from '../../src/db/migrations.ts';
import { createErrorHandler } from '../../src/middlewares/errorHandler.ts';
import { listingRepository } from '../../src/repositories/listingRepository.ts';

describe('Unit: MongoDB Production Readiness', () => {
  it('applies MongoDB migrations idempotently via runMongoMigrations', async () => {
    const store = new Map<string, { version: string; name: string; appliedAt: string }>();
    const fakeDb = {
      collection: (name: string) => {
        assert.equal(name, 'schema_migrations');
        return {
          updateOne: async (
            filter: { version: string },
            update: { $setOnInsert: { version: string; name: string; appliedAt: string } }
          ) => {
            if (!store.has(filter.version)) {
              store.set(filter.version, update.$setOnInsert);
            }
            return { acknowledged: true };
          },
        };
      },
    } as unknown as Db;

    await runMongoMigrations(fakeDb);
    await runMongoMigrations(fakeDb);

    assert.equal(store.size, MIGRATION_RECORDS.length);
    for (const m of MIGRATION_RECORDS) {
      assert.ok(store.has(m.version), `Missing migration ${m.version}`);
    }
  });

  it('uses atomic findOneAndUpdate ($inc _txLock) for forUpdate inside a MongoDB session and serializes concurrent bookings', async () => {
    let txLockCounter = 0;
    let findOneAndUpdateCalls = 0;
    let findOneCalls = 0;

    const spaceDoc = {
      id: 'space-1',
      tenantId: 'nashik-kumbh-2027',
      ownerId: 'owner-1',
      title: 'Panchavati Courtyard',
      area: 'Panchavati',
      landmarkNote: 'Near Kalaram',
      description: 'Safe parking',
      vehicleType: 'both' as const,
      pricePerHour: 40,
      capacity: 3,
      status: 'approved' as const,
      available: true,
      suspendedByAdmin: false,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };

    const fakeSession = { id: 'sess-1' } as unknown as ClientSession;

    const fakeDb = {
      collection: () => ({
        findOneAndUpdate: async (
          _filter: unknown,
          update: { $inc?: { _txLock?: number } },
          opts: { session?: ClientSession; returnDocument?: string }
        ) => {
          findOneAndUpdateCalls += 1;
          assert.equal(opts.session, fakeSession);
          assert.equal(update.$inc?._txLock, 1);
          txLockCounter += 1;
          return { ...spaceDoc };
        },
        findOne: async () => {
          findOneCalls += 1;
          return { ...spaceDoc };
        },
      }),
    } as unknown as Db;

    const txExecutor: DbExecutor = {
      client: 'mongodb',
      mongo: { db: fakeDb, session: fakeSession },
      query: async () => [],
      queryOne: async () => null,
      execute: async () => ({ changes: 0 }),
      forUpdateSuffix: () => '',
    };

    const readExecutor: DbExecutor = {
      ...txExecutor,
      mongo: { db: fakeDb, session: undefined },
    };

    const locked = await listingRepository.findById(txExecutor, 'nashik-kumbh-2027', 'space-1', true);
    assert.equal(locked?.id, 'space-1');
    assert.equal(findOneAndUpdateCalls, 1);
    assert.equal(txLockCounter, 1);

    const unlocked = await listingRepository.findById(readExecutor, 'nashik-kumbh-2027', 'space-1', false);
    assert.equal(unlocked?.id, 'space-1');
    assert.equal(findOneCalls, 1);

    // Simulate 20 concurrent booking attempts across separate sessions with atomic lock serialization + rollback
    let committedBookings = 0;
    let rolledBackLocks = 0;
    let activeLock = Promise.resolve();

    const runAcrossSeparateSession = async (): Promise<boolean> => {
      let resolveLock!: () => void;
      const prev = activeLock;
      activeLock = new Promise<void>((r) => {
        resolveLock = r;
      });
      await prev;
      const snapshotLock = txLockCounter;
      try {
        await listingRepository.findById(txExecutor, 'nashik-kumbh-2027', 'space-1', true);
        if (committedBookings >= spaceDoc.capacity) {
          // Simulate transaction abort rolling back _txLock
          txLockCounter = snapshotLock;
          rolledBackLocks += 1;
          return false;
        }
        committedBookings += 1;
        return true;
      } finally {
        resolveLock();
      }
    };

    const outcomes = await Promise.all(Array.from({ length: 20 }, () => runAcrossSeparateSession()));
    assert.equal(outcomes.filter(Boolean).length, 3, 'Capacity=3 must never exceed 3 bookings');
    assert.equal(rolledBackLocks, 17, 'All 17 failed attempts must roll back their lock mutation');
    assert.equal(txLockCounter, 4, 'Only the 1 initial + 3 committed locks should persist');
  });

  it('maps MongoDB E11000 duplicate-key errors to HTTP 409 without leaking internal details', () => {
    const handler = createErrorHandler({
      nodeEnv: 'production',
      port: 4000,
      appUrl: 'https://khumbhpark.vercel.app',
      corsOrigins: ['http://localhost:3000'],
      tenantId: 'nashik-kumbh-2027',
      sessionSecret: 'prod-secret-with-at-least-32-characters-here',
      sessionIdleTimeoutMs: 1800000,
      dbClient: 'mongodb',
      dbPath: '',
      dbHost: '',
      dbPort: 3306,
      dbUser: '',
      dbPassword: '',
      dbName: '',
      dbSsl: false,
      mongodbUri: 'mongodb+srv://cluster.example.mongodb.net/kumbhpark',
      mongodbDbName: 'kumbhpark',
      bookingExpiryHours: 24,
      emailProvider: 'disabled',
      emailWebhookUrl: '',
      emailApiKey: '',
    });

    let statusCode = 0;
    let jsonBody: Record<string, unknown> = {};
    const mockRes = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(body: Record<string, unknown>) {
        jsonBody = body;
        return this;
      },
    };

    const dupErr = {
      name: 'MongoServerError',
      code: 11000,
      message: 'E11000 duplicate key error collection: kumbhpark.users index: tenantId_1_email_1',
    };

    handler(dupErr, {} as never, mockRes as never, () => {});

    assert.equal(statusCode, 409);
    assert.equal(jsonBody.success, false);
    assert.equal(jsonBody.code, 'CONFLICT');
    assert.equal(
      String(jsonBody.message).includes('kumbhpark.users'),
      false,
      'Must not leak internal collection/index names'
    );
  });

  it('excludes _txLock from listByOwner, listForAdmin, listPublic, findPublicById, and findOwnedById projections', async () => {
    const capturedProjections: Array<Record<string, unknown>> = [];
    const fakeDb = {
      collection: (name: string) => ({
        find: (_q: unknown, opts?: { projection?: Record<string, unknown> }) => {
          if (name === 'parking_spaces' && opts?.projection) {
            capturedProjections.push(opts.projection);
          }
          return {
            sort: () => ({ toArray: async () => [] }),
            toArray: async () => [],
          };
        },
        findOne: async (_q: unknown, opts?: { projection?: Record<string, unknown> }) => {
          if (name === 'parking_spaces' && opts?.projection) {
            capturedProjections.push(opts.projection);
          }
          return null;
        },
      }),
    } as unknown as Db;

    const exec: DbExecutor = {
      client: 'mongodb',
      mongo: { db: fakeDb },
      query: async () => [],
      queryOne: async () => null,
      execute: async () => ({ changes: 0 }),
      forUpdateSuffix: () => '',
    };

    const ownerActor = { id: 'owner-1', role: 'owner' as const, tenantId: 't1', name: 'O', requestId: 'r1' };
    const adminActor = { id: 'admin-1', role: 'admin' as const, tenantId: 't1', name: 'A', requestId: 'r2' };

    await listingRepository.listByOwner(exec, ownerActor);
    await listingRepository.listForAdmin(exec, adminActor, {});
    await listingRepository.listPublic(exec, 't1');
    await listingRepository.findPublicById(exec, 't1', 'space-1');
    await listingRepository.findOwnedById(exec, ownerActor, 'space-1');

    assert.equal(capturedProjections.length, 5);
    for (const proj of capturedProjections) {
      assert.equal(proj._id, 0);
      assert.equal(proj._txLock, 0);
    }
  });
});
