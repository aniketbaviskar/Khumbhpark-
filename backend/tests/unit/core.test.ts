import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDatabaseClient, validateMongoUri } from '../../src/config/database.ts';
import { AppError } from '../../src/utils/appError.ts';
import {
  hashPassword,
  signHmacPayload,
  verifyHmacPayload,
  verifyPassword,
} from '../../src/utils/crypto.ts';
import { computeHoursBetween, intervalsOverlap } from '../../src/utils/time.ts';
import {
  isValidIndianPhone,
  validateBookingRequestInput,
  validateListingInput,
  validateRegisterInput,
} from '../../src/validators/schemas.ts';

describe('Unit: Crypto & Session Signing', () => {
  it('hashes and verifies passwords with scrypt timing-safe check', () => {
    const hash = hashPassword('Kumbh2027!');
    assert.ok(hash.startsWith('scrypt$'));
    assert.equal(verifyPassword('Kumbh2027!', hash), true);
    assert.equal(verifyPassword('WrongPass!', hash), false);
  });

  it('signs and verifies HMAC payloads and rejects tampered tokens', () => {
    const secret = 'test-secret-32-chars-minimum-value';
    const token = signHmacPayload({ uid: 'u1', role: 'visitor' }, secret);
    const decoded = verifyHmacPayload<{ uid: string; role: string }>(token, secret);
    assert.deepEqual(decoded, { uid: 'u1', role: 'visitor' });

    const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
    assert.equal(verifyHmacPayload(tampered, secret), null);
  });
});

describe('Unit: Validators & Boundary Rules', () => {
  it('enforces 10-digit Indian mobile boundary (9 and 11 rejected, 10 accepted)', () => {
    assert.equal(isValidIndianPhone('982204411'), false); // 9 digits
    assert.equal(isValidIndianPhone('98220441101'), false); // 11 digits
    assert.equal(isValidIndianPhone('9822044110'), true);
    assert.equal(isValidIndianPhone('98220 44110'), true);
  });

  it('rejects admin role on registration and short passwords', () => {
    assert.throws(
      () =>
        validateRegisterInput({
          name: 'Test',
          email: 'test@example.in',
          phone: '9822044110',
          password: 'Password1!',
          role: 'admin',
        }),
      (err: unknown) => err instanceof AppError && err.status === 403
    );

    assert.throws(
      () =>
        validateRegisterInput({
          name: 'Test',
          email: 'test@example.in',
          phone: '9822044110',
          password: 'short',
          role: 'visitor',
        }),
      (err: unknown) => err instanceof AppError && err.status === 422
    );
  });

  it('rejects listing price <= 0, capacity <= 0, and description > 1000 chars', () => {
    assert.throws(
      () =>
        validateListingInput({
          title: 'My Lot',
          area: 'Panchavati',
          description: 'Clean slot',
          vehicleType: 'car',
          pricePerHour: 0,
          capacity: 2,
        }),
      (err: unknown) => err instanceof AppError && err.status === 422
    );

    assert.throws(
      () =>
        validateListingInput({
          title: 'My Lot',
          area: 'Panchavati',
          description: 'a'.repeat(1001),
          vehicleType: 'car',
          pricePerHour: 40,
          capacity: 2,
        }),
      (err: unknown) => err instanceof AppError && err.status === 422
    );
  });

  it('rejects past booking start times and end <= start', () => {
    assert.throws(
      () =>
        validateBookingRequestInput({
          parkingId: 'space-1',
          date: '2020-01-01',
          startTime: '09:00',
          endTime: '12:00',
          vehicleNumber: 'MH 12 AB 1234',
          idempotencyKey: 'k1',
        }),
      (err: unknown) => err instanceof AppError && err.status === 422
    );

    assert.throws(
      () =>
        validateBookingRequestInput({
          parkingId: 'space-1',
          date: '2028-08-14',
          startTime: '14:00',
          endTime: '12:00',
          vehicleNumber: 'MH 12 AB 1234',
          idempotencyKey: 'k2',
        }),
      (err: unknown) => err instanceof AppError && err.status === 422
    );
  });
});

describe('Unit: Overlap & Duration Helpers', () => {
  it('allows adjacent slots and detects intersecting intervals', () => {
    assert.equal(intervalsOverlap('07:00', '10:00', '10:00', '13:00'), false);
    assert.equal(intervalsOverlap('07:00', '10:00', '09:59', '13:00'), true);
    assert.equal(computeHoursBetween('07:00', '10:30'), 3.5);
  });
});

describe('Unit: MongoDB Database Adapter Guard', () => {
  it('creates mongodb client and rejects unreplaced <db_password> URI placeholder', async () => {
    const mongoDb = createDatabaseClient({
      nodeEnv: 'test',
      port: 0,
      appUrl: 'http://localhost:3000',
      corsOrigins: ['http://localhost:3000'],
      tenantId: 'nashik-kumbh-2027',
      sessionSecret: 'test-session-secret-with-at-least-32-characters',
      sessionIdleTimeoutMs: 1800000,
      dbClient: 'mongodb',
      dbPath: ':memory:',
      dbHost: '127.0.0.1',
      dbPort: 3306,
      dbUser: 'u',
      dbPassword: '',
      dbName: 'kumbhpark',
      dbSsl: false,
      mongodbUri: 'mongodb+srv://user:<db_password>@cluster1.example.mongodb.net/',
      mongodbDbName: 'kumbhpark',
      bookingExpiryHours: 24,
      emailProvider: 'disabled',
      emailWebhookUrl: '',
      emailApiKey: '',
    });
    assert.equal(mongoDb.client, 'mongodb');
    await assert.rejects(() => mongoDb.initSchema(), /Replace <db_password>/);
  });

  it('rejects malformed or unencoded MONGODB_URI passwords without leaking credentials', () => {
    assert.throws(
      () => validateMongoUri('mongodb+srv://kumbhuser:secret@123@cluster0.example.mongodb.net/kumbhpark'),
      (err: Error) => {
        assert.match(err.message, /Unencoded reserved character/);
        assert.equal(err.message.includes('secret@123'), false);
        assert.equal(err.message.includes('kumbhuser'), false);
        return true;
      }
    );
    assert.throws(
      () => validateMongoUri('mongodb+srv://kumbhuser:<password>@cluster0.example.mongodb.net/kumbhpark'),
      /angle-bracket placeholder/
    );
    assert.doesNotThrow(() =>
      validateMongoUri('mongodb+srv://kumbhuser:secret%40123@cluster0.example.mongodb.net/kumbhpark?retryWrites=true&w=majority')
    );
  });
});
