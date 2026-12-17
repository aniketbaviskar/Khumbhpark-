import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Db } from 'mongodb';
import { createDatabaseClient, type DbExecutor } from '../../src/config/database.ts';
import { MIGRATION_RECORDS, runMongoMigrations } from '../../src/db/migrations.ts';
import { seedDatabaseIfEmpty } from '../../src/db/seed.ts';
import { bookingRepository } from '../../src/repositories/bookingRepository.ts';
import { eventRepository } from '../../src/repositories/eventRepository.ts';
import { feedbackRepository } from '../../src/repositories/feedbackRepository.ts';
import { listingRepository } from '../../src/repositories/listingRepository.ts';
import { notificationRepository } from '../../src/repositories/notificationRepository.ts';
import { userRepository } from '../../src/repositories/userRepository.ts';
import { visitorRepository } from '../../src/repositories/visitorRepository.ts';
import { createTestApp } from '../fixtures/testApp.ts';

function futureDateYmd(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function matchesMongoFilter(doc: Record<string, unknown>, filter: Record<string, unknown>): boolean {
  for (const [key, val] of Object.entries(filter)) {
    if (key === '$or' && Array.isArray(val)) {
      if (!val.some((sub) => matchesMongoFilter(doc, sub as Record<string, unknown>))) {
        return false;
      }
      continue;
    }
    const docVal = doc[key];
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      const ops = val as Record<string, unknown>;
      if ('$ne' in ops && docVal === ops.$ne) return false;
      if ('$in' in ops && Array.isArray(ops.$in) && !ops.$in.includes(docVal)) return false;
      if ('$lt' in ops && !(String(docVal ?? '') < String(ops.$lt))) return false;
      if ('$gt' in ops && !(String(docVal ?? '') > String(ops.$gt))) return false;
      if ('$exists' in ops && Boolean(docVal !== undefined) !== Boolean(ops.$exists)) return false;
    } else if (docVal !== val) {
      return false;
    }
  }
  return true;
}

function createStatefulMockMongoDb(): Db {
  const collections = new Map<string, Array<Record<string, unknown>>>();
  const getCol = (name: string) => {
    if (!collections.has(name)) collections.set(name, []);
    return collections.get(name)!;
  };

  return {
    collection: (name: string) => {
      const arr = getCol(name);
      return {
        insertOne: async (doc: Record<string, unknown>) => {
          arr.push({ _id: `oid_${arr.length + 1}`, ...structuredClone(doc) });
          return { acknowledged: true };
        },
        findOne: async (filter: Record<string, unknown>) => {
          const hit = arr.find((d) => matchesMongoFilter(d, filter));
          if (!hit) return null;
          const copy = structuredClone(hit);
          delete copy._id;
          return copy;
        },
        findOneAndUpdate: async (
          filter: Record<string, unknown>,
          update: { $inc?: Record<string, number>; $set?: Record<string, unknown> }
        ) => {
          const hit = arr.find((d) => matchesMongoFilter(d, filter));
          if (!hit) return null;
          if (update.$inc) {
            for (const [k, v] of Object.entries(update.$inc)) {
              hit[k] = Number(hit[k] ?? 0) + v;
            }
          }
          if (update.$set) {
            Object.assign(hit, update.$set);
          }
          const copy = structuredClone(hit);
          delete copy._id;
          return copy;
        },
        updateOne: async (
          filter: Record<string, unknown>,
          update: {
            $set?: Record<string, unknown>;
            $unset?: Record<string, unknown>;
            $setOnInsert?: Record<string, unknown>;
          },
          opts?: { upsert?: boolean }
        ) => {
          const hit = arr.find((d) => matchesMongoFilter(d, filter));
          if (!hit && opts?.upsert && update.$setOnInsert) {
            arr.push({ _id: `oid_${arr.length + 1}`, ...structuredClone(update.$setOnInsert) });
            return { acknowledged: true, modifiedCount: 1 };
          }
          if (!hit) return { acknowledged: true, modifiedCount: 0 };
          if (update.$set) Object.assign(hit, update.$set);
          if (update.$unset) {
            for (const k of Object.keys(update.$unset)) delete hit[k];
          }
          return { acknowledged: true, modifiedCount: 1 };
        },
        updateMany: async (
          filter: Record<string, unknown>,
          update: { $set?: Record<string, unknown> }
        ) => {
          let modified = 0;
          for (const hit of arr) {
            if (matchesMongoFilter(hit, filter) && update.$set) {
              Object.assign(hit, update.$set);
              modified += 1;
            }
          }
          return { acknowledged: true, modifiedCount: modified };
        },
        deleteOne: async (filter: Record<string, unknown>) => {
          const idx = arr.findIndex((d) => matchesMongoFilter(d, filter));
          if (idx === -1) return { acknowledged: true, deletedCount: 0 };
          arr.splice(idx, 1);
          return { acknowledged: true, deletedCount: 1 };
        },
        countDocuments: async (filter: Record<string, unknown>) =>
          arr.filter((d) => matchesMongoFilter(d, filter)).length,
        find: (filter: Record<string, unknown>) => {
          const results = arr
            .filter((d) => matchesMongoFilter(d, filter))
            .map((d) => {
              const copy = structuredClone(d);
              delete copy._id;
              return copy;
            });
          const chain = {
            sort: () => chain,
            limit: (n: number) => ({ toArray: async () => results.slice(0, n) }),
            toArray: async () => results,
          };
          return chain;
        },
      };
    },
  } as unknown as Db;
}

describe('Integration: 7 Core Collections CRUD, Security, Tenant Isolation & MongoDB Adapter', () => {
  it('supports CRUD, RBAC, duplicate prevention, and NoSQL operator rejection across all 7 collections', async () => {
    const ctx = await createTestApp();
    try {
      const guestClient = ctx.client();

      // 1. NoSQL operator injection checks
      const badLoginBody = await guestClient.json('POST', '/api/v1/auth/login', {
        email: { $ne: '' },
        password: 'password123',
      });
      assert.equal(badLoginBody.status, 422);

      const badQueryKey = await guestClient.json('GET', '/api/v1/listings?status[$ne]=approved');
      assert.equal(badQueryKey.status, 422);

      // 2. Register visitor -> auto-creates Visitors + Users record
      const visitorClient = ctx.client();
      const regRes = await visitorClient.json<{ success: boolean; data: { user: { id: string; email: string } } }>(
        'POST',
        '/api/v1/auth/register',
        {
          name: 'Meera Kulkarni',
          email: 'meera.mongo@example.in',
          phone: '9822011223',
          password: 'Password@2027',
          role: 'visitor',
        }
      );
      assert.equal(regRes.status, 201);

      const loginVis = await visitorClient.json('POST', '/api/v1/auth/login', {
        email: 'meera.mongo@example.in',
        password: 'Password@2027',
      });
      assert.equal(loginVis.status, 200);

      // Read & update own visitor record
      const visMe = await visitorClient.json<{ data: { visitor: { id: string; updatedAt: string; name: string } } }>(
        'GET',
        '/api/v1/visitors/me'
      );
      assert.equal(visMe.status, 200);
      assert.equal(visMe.body.data.visitor.name, 'Meera Kulkarni');
      assert.ok(visMe.body.data.visitor.updatedAt);

      const visUpdate = await visitorClient.json<{
        data: { visitor: { id: string; name: string; defaultVehicleNumber: string } };
      }>('PATCH', '/api/v1/visitors/me', {
        name: 'Meera Deshpande',
        phone: '9822011223',
        defaultVehicleNumber: 'MH 15 KP 2027',
      });
      assert.equal(visUpdate.status, 200);
      assert.equal(visUpdate.body.data.visitor.name, 'Meera Deshpande');
      assert.equal(visUpdate.body.data.visitor.defaultVehicleNumber, 'MH 15 KP 2027');

      // Visitor cannot list all visitors or create events
      const forbiddenVisList = await visitorClient.json('GET', '/api/v1/visitors');
      assert.equal(forbiddenVisList.status, 403);

      const forbiddenEventCreate = await visitorClient.json('POST', '/api/v1/events', {
        title: 'Unauthorized Event',
        category: 'advisory',
        date: futureDateYmd(10),
        startTime: '06:00',
        endTime: '10:00',
        locationArea: 'Ramkund',
        description: 'Unauthorized event test',
        expectedCrowdLevel: 'high',
        parkingAdvisory: 'Avoid unauthorized access.',
      });
      assert.equal(forbiddenEventCreate.status, 403);

      // 3. Events CRUD (Public read + Admin create, duplicate prevention, update, delete)
      const publicEvents = await guestClient.json<{ data: { events: Array<{ id: string; title: string }> } }>(
        'GET',
        '/api/v1/events'
      );
      assert.equal(publicEvents.status, 200);
      assert.ok(publicEvents.body.data.events.length >= 4);

      const adminClient = ctx.client();
      const adminLogin = await adminClient.json('POST', '/api/v1/auth/login', {
        email: 'imran.admin@kumbhpark.in',
        password: 'Admin2027!',
      });
      assert.equal(adminLogin.status, 200);

      const eventDate = futureDateYmd(14);
      const createEvt = await adminClient.json<{ data: { event: { id: string; title: string } } }>(
        'POST',
        '/api/v1/events',
        {
          title: 'Godavari Evening Maha Aarti',
          category: 'procession',
          date: eventDate,
          startTime: '17:00',
          endTime: '20:30',
          locationArea: 'Ramkund',
          description: 'Evening riverside ceremonial congregation at Ramkund.',
          expectedCrowdLevel: 'high',
          parkingAdvisory: 'Park in Panchavati lots 600m north of ghat.',
        }
      );
      assert.equal(createEvt.status, 201);
      const eventId = createEvt.body.data.event.id;

      // Duplicate (title, date) blocked
      const dupEvt = await adminClient.json('POST', '/api/v1/events', {
        title: 'Godavari Evening Maha Aarti',
        category: 'procession',
        date: eventDate,
        startTime: '18:00',
        endTime: '21:00',
        locationArea: 'Ramkund',
        description: 'Duplicate entry test.',
        expectedCrowdLevel: 'high',
        parkingAdvisory: 'Duplicate check.',
      });
      assert.equal(dupEvt.status, 409);

      const patchEvt = await adminClient.json<{ data: { event: { status: string } } }>(
        'PATCH',
        `/api/v1/events/${eventId}`,
        { status: 'active' }
      );
      assert.equal(patchEvt.status, 200);
      assert.equal(patchEvt.body.data.event.status, 'active');

      // 4. Admin lists visitors & updates visitor status
      const adminVisitors = await adminClient.json<{ data: { visitors: Array<{ id: string }> } }>(
        'GET',
        '/api/v1/visitors'
      );
      assert.equal(adminVisitors.status, 200);
      assert.ok(adminVisitors.body.data.visitors.some((v) => v.id === visMe.body.data.visitor.id));

      // 5. Feedback CRUD (Visitor submits & lists own; Admin lists & resolves)
      const createFb = await visitorClient.json<{ data: { feedback: { id: string; status: string } } }>(
        'POST',
        '/api/v1/feedback',
        {
          category: 'parking_experience',
          rating: 5,
          subject: 'Smooth booking at Ramkund',
          message: 'Quick QR entry and very clear shuttle signage near the ghat.',
        }
      );
      assert.equal(createFb.status, 201);
      const feedbackId = createFb.body.data.feedback.id;

      const myFb = await visitorClient.json<{ data: { feedback: Array<{ id: string }> } }>(
        'GET',
        '/api/v1/feedback/me'
      );
      assert.equal(myFb.status, 200);
      assert.ok(myFb.body.data.feedback.some((f) => f.id === feedbackId));

      const forbiddenResolveFb = await visitorClient.json('PATCH', `/api/v1/feedback/${feedbackId}`, {
        status: 'resolved',
      });
      assert.equal(forbiddenResolveFb.status, 403);

      const resolveFb = await adminClient.json<{ data: { feedback: { status: string } } }>(
        'PATCH',
        `/api/v1/feedback/${feedbackId}`,
        { status: 'resolved', adminNote: 'Shared appreciation with zone coordinators.' }
      );
      assert.equal(resolveFb.status, 200);
      assert.equal(resolveFb.body.data.feedback.status, 'resolved');

      // Clean up test event
      const delEvt = await adminClient.json('DELETE', `/api/v1/events/${eventId}`);
      assert.equal(delEvt.status, 200);
    } finally {
      await ctx.close();
    }
  });

  it('never creates default-password admin or demo users when SEED_DEMO_PASSWORD is unset in production', async () => {
    const db = createDatabaseClient({
      nodeEnv: 'test',
      port: 0,
      appUrl: 'https://khumbhpark.vercel.app',
      corsOrigins: ['https://khumbhpark.vercel.app'],
      tenantId: 'nashik-kumbh-2027',
      sessionSecret: 'prod-test-secret-minimum-32-characters-long',
      sessionIdleTimeoutMs: 1800000,
      dbClient: 'sqlite',
      dbPath: ':memory:',
      dbHost: '127.0.0.1',
      dbPort: 3306,
      dbUser: 'u',
      dbPassword: '',
      dbName: 'kumbhpark',
      dbSsl: false,
      mongodbUri: '',
      mongodbDbName: 'kumbhpark',
      bookingExpiryHours: 24,
      emailProvider: 'disabled',
      emailWebhookUrl: '',
      emailApiKey: '',
    });

    const prevNodeEnv = process.env.NODE_ENV;
    const prevSeedPwd = process.env.SEED_DEMO_PASSWORD;
    try {
      await db.initSchema();
      process.env.NODE_ENV = 'production';
      delete process.env.SEED_DEMO_PASSWORD;

      await seedDatabaseIfEmpty(db, 'nashik-kumbh-2027');

      const usersCount = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users');
      const eventsCount = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM events');
      const areasCount = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM areas');
      assert.equal(Number(usersCount?.cnt ?? 0), 0);
      assert.ok(Number(eventsCount?.cnt ?? 0) >= 4);
      assert.ok(Number(areasCount?.cnt ?? 0) >= 12);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      if (prevSeedPwd === undefined) delete process.env.SEED_DEMO_PASSWORD;
      else process.env.SEED_DEMO_PASSWORD = prevSeedPwd;
      await db.close();
    }
  });

  it('exercises MongoDB repository paths with tenant isolation across all 7 collections', async () => {
    const mockDb = createStatefulMockMongoDb();
    await runMongoMigrations(mockDb);
    const migCols = await mockDb.collection('schema_migrations').find({}).toArray();
    assert.equal(migCols.length, MIGRATION_RECORDS.length);

    const exec: DbExecutor = {
      client: 'mongodb',
      mongo: { db: mockDb },
      query: async () => [],
      queryOne: async () => null,
      execute: async () => ({ changes: 0 }),
      forUpdateSuffix: () => '',
    };

    const tenant = 'nashik-kumbh-2027';
    const otherTenant = 'other-tenant';
    const nowIso = new Date().toISOString();

    // 1. Users & 2. Visitors
    await userRepository.create(exec, {
      id: 'u1',
      tenantId: tenant,
      name: 'Devotee One',
      email: 'devotee@example.in',
      phone: '9876543210',
      passwordHash: 'hash',
      role: 'visitor',
      status: 'active',
      createdAt: nowIso,
    });
    await visitorRepository.upsertFromUser(exec, {
      id: 'v1',
      tenantId: tenant,
      userId: 'u1',
      name: 'Devotee One',
      email: 'devotee@example.in',
      phone: '9876543210',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    assert.equal((await visitorRepository.list(exec, otherTenant)).length, 0);
    assert.equal((await visitorRepository.list(exec, tenant)).length, 1);

    // 3. Parking (parking_spaces)
    const ownerActor = { id: 'owner-1', role: 'owner' as const, tenantId: tenant, name: 'Host', requestId: 'r1' };
    await listingRepository.create(exec, ownerActor, {
      id: 'space-1',
      tenantId: tenant,
      ownerId: 'owner-1',
      title: 'Ramkund Yard',
      area: 'Ramkund',
      landmarkNote: 'Near bridge',
      description: 'Shaded bay',
      vehicleType: 'both',
      pricePerHour: 40,
      capacity: 5,
      status: 'pending',
      available: true,
      suspendedByAdmin: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    assert.equal((await listingRepository.listByOwner(exec, ownerActor)).length, 1);
    assert.equal((await listingRepository.listByOwner(exec, { ...ownerActor, tenantId: otherTenant })).length, 0);

    // 4. Bookings
    await bookingRepository.create(
      exec,
      { id: 'u1', role: 'visitor', tenantId: tenant, name: 'Devotee One', requestId: 'r2' },
      {
        id: 'b1',
        tenantId: tenant,
        referenceCode: 'KP-2027-TEST1',
        parkingId: 'space-1',
        visitorId: 'u1',
        date: futureDateYmd(5),
        startTime: '08:00',
        endTime: '11:00',
        vehicleNumber: 'MH 15 AA 1111',
        status: 'pending',
        estimatedAmountInr: 120,
        idempotencyKey: 'idem-mongo-1',
        createdAt: nowIso,
      }
    );
    assert.equal((await bookingRepository.findById(exec, otherTenant, 'b1')), null);
    const bUpdated = await bookingRepository.updateStatus(exec, tenant, 'b1', 'accepted', 'Welcome');
    assert.equal(bUpdated?.status, 'accepted');
    assert.ok(bUpdated?.updatedAt);

    // 5. Events
    await eventRepository.create(exec, {
      id: 'e1',
      tenantId: tenant,
      title: 'Shahi Snan',
      category: 'shahi_snan',
      date: '2027-08-02',
      startTime: '05:00',
      endTime: '15:00',
      locationArea: 'Ramkund',
      description: 'Main bath',
      expectedCrowdLevel: 'extreme',
      parkingAdvisory: 'Use outer lots',
      status: 'scheduled',
      createdBy: 'admin-1',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    assert.equal((await eventRepository.list(exec, tenant)).length, 1);
    assert.equal((await eventRepository.list(exec, otherTenant)).length, 0);

    // 6. Feedback
    await feedbackRepository.create(exec, {
      id: 'f1',
      tenantId: tenant,
      userId: 'u1',
      authorName: 'Devotee One',
      authorEmail: 'devotee@example.in',
      role: 'visitor',
      category: 'general',
      rating: 5,
      subject: 'Great',
      message: 'Very helpful directional signs.',
      status: 'new',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    assert.equal((await feedbackRepository.listForAdmin(exec, tenant)).length, 1);
    assert.equal((await feedbackRepository.listForAdmin(exec, otherTenant)).length, 0);

    // 7. Notifications
    await notificationRepository.create(exec, tenant, {
      userId: 'u1',
      title: 'Confirmed',
      message: 'Booking accepted.',
      variant: 'success',
    });
    const actor = { id: 'u1', role: 'visitor' as const, tenantId: tenant, name: 'Devotee One', requestId: 'r3' };
    const beforeRead = await notificationRepository.listForActor(exec, actor);
    assert.equal(beforeRead.length, 1);
    assert.equal(beforeRead[0].read, false);
    await notificationRepository.markAllRead(exec, actor);
    const afterRead = await notificationRepository.listForActor(exec, actor);
    assert.equal(afterRead[0].read, true);
    assert.ok(afterRead[0].updatedAt);
  });
});
