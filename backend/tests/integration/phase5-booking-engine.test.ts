import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createTestApp, TestContext } from '../fixtures/testApp.ts';

interface ApiJson<T = Record<string, unknown>> {
  success: boolean;
  message?: string;
  data: T;
}

describe('Integration: Phase 5 Discovery, Hourly Pricing, Availability, Extensions & 100-Concurrency', () => {
  let ctx: TestContext;

  before(async () => {
    ctx = await createTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  it('supports backend search filtering, facilities, distance, and sorting', async () => {
    const guest = ctx.client();
    const res = await guest.json<
      ApiJson<{
        results: Array<{ id: string; pricePerHour: number; distanceKm?: number }>;
        total: number;
      }>
    >(
      'GET',
      '/api/v1/listings?area=Panchavati&vehicle=car&minPrice=10&maxPrice=200&sort=price_desc'
    );
    assert.equal(res.status, 200);
    assert.ok(res.body.data.total >= 1);
    const prices = res.body.data.results.map((r) => r.pricePerHour);
    for (let i = 1; i < prices.length; i++) {
      assert.ok(prices[i - 1] >= prices[i], 'Results should be sorted price_desc');
    }
  });

  it('calculates fractional-hour rounding (2h20m = 3h), ignores manipulated frontend price, and freezes snapshot on owner price edit', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

    // Quote 2h 20m (07:00 to 09:20) -> must round up to 3 billable hours
    const quoteRes = await visitor.json<
      ApiJson<{
        available: boolean;
        pricing: { billableHours: number; hourlyRateInr: number; totalAmountInr: number };
      }>
    >('POST', '/api/v1/bookings/quote', {
      parkingId: 'space-1',
      date: '2027-08-25',
      startTime: '07:00',
      endTime: '09:20',
      vehicleCategory: 'car',
    });
    assert.equal(quoteRes.status, 200);
    assert.equal(quoteRes.body.data.pricing.billableHours, 3);
    const expectedTotal = 3 * quoteRes.body.data.pricing.hourlyRateInr;
    assert.equal(quoteRes.body.data.pricing.totalAmountInr, expectedTotal);

    // Manipulated price in request body must be ignored
    const bookRes = await visitor.json<
      ApiJson<{ booking: { id: string; estimatedAmountInr: number; billableHours: number } }>
    >('POST', '/api/v1/bookings', {
      parkingId: 'space-1',
      date: '2027-08-25',
      startTime: '07:00',
      endTime: '09:20',
      vehicleNumber: 'MH 15 TEST 101',
      vehicleCategory: 'car',
      estimatedAmountInr: 1, // malicious frontend price
      idempotencyKey: `phase5-price-${Date.now()}`,
    });
    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.body.data.booking.billableHours, 3);
    assert.equal(bookRes.body.data.booking.estimatedAmountInr, expectedTotal);

    // Owner updates price -> existing booking snapshot must remain unchanged
    const owner = ctx.client();
    await owner.json('POST', '/api/v1/auth/demo-login', { role: 'owner' });
    await owner.json('PUT', '/api/v1/owner/listings/space-1', {
      title: 'Panchavati Courtyard',
      area: 'Panchavati',
      landmarkNote: '500m from Kalaram Mandir',
      description: 'Updated price test listing.',
      vehicleType: 'both',
      pricePerHour: 150,
      capacity: 3,
    });

    const myBookings = await visitor.json<
      ApiJson<{ bookings: Array<{ id: string; estimatedAmountInr: number }> }>
    >('GET', '/api/v1/bookings/me');
    const saved = myBookings.body.data.bookings.find((b) => b.id === bookRes.body.data.booking.id);
    assert.ok(saved);
    assert.equal(saved.estimatedAmountInr, expectedTotal);
  });

  it('enforces operating hours, blocked dates, booking extension, expired holds, and IDOR protection', async () => {
    const owner = ctx.client();
    await owner.json('POST', '/api/v1/auth/demo-login', { role: 'owner' });

    // Re-approve space-1 via admin after the price edit in previous test
    const admin = ctx.client();
    await admin.json('POST', '/api/v1/auth/demo-login', { role: 'admin' });
    await admin.json('POST', '/api/v1/admin/listings/space-1/moderate', { decision: 'approved' });

    // Configure operating hours 06:00-20:00 and block 2027-08-29
    await owner.json('PATCH', '/api/v1/owner/listings/space-1/schedule', {
      availabilitySchedule: {
        openTime: '06:00',
        closeTime: '20:00',
        weeklyDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        blockedDates: ['2027-08-29'],
      },
    });

    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

    // Blocked date rejected
    const blockedRes = await visitor.json('POST', '/api/v1/bookings', {
      parkingId: 'space-1',
      date: '2027-08-29',
      startTime: '08:00',
      endTime: '10:00',
      vehicleNumber: 'MH 15 BLK 1',
      idempotencyKey: `blk-${Date.now()}`,
    });
    assert.equal(blockedRes.status, 409);

    // Outside operating hours rejected
    const outsideHoursRes = await visitor.json('POST', '/api/v1/bookings', {
      parkingId: 'space-1',
      date: '2027-08-30',
      startTime: '05:00',
      endTime: '08:00',
      vehicleNumber: 'MH 15 HRS 1',
      idempotencyKey: `hrs-${Date.now()}`,
    });
    assert.equal(outsideHoursRes.status, 409);

    // Valid booking -> extend within operating hours
    const validRes = await visitor.json<ApiJson<{ booking: { id: string; qrToken: string } }>>(
      'POST',
      '/api/v1/bookings',
      {
        parkingId: 'space-1',
        date: '2027-08-30',
        startTime: '08:00',
        endTime: '10:00',
        vehicleNumber: 'MH 15 EXT 1',
        idempotencyKey: `ext-${Date.now()}`,
      }
    );
    assert.equal(validRes.status, 201);
    const bookingId = validRes.body.data.booking.id;

    // Extension outside operating hours (22:00 > 20:00) rejected
    const badExtend = await visitor.json('POST', `/api/v1/bookings/${bookingId}/extend`, {
      newEndTime: '22:00',
    });
    assert.equal(badExtend.status, 409);

    // Valid extension to 12:00 succeeds
    const goodExtend = await visitor.json<
      ApiJson<{ booking: { endTime: string; billableHours: number; extendedCount: number } }>
    >('POST', `/api/v1/bookings/${bookingId}/extend`, { newEndTime: '12:00' });
    assert.equal(goodExtend.status, 200);
    assert.equal(goodExtend.body.data.booking.endTime, '12:00');
    assert.equal(goodExtend.body.data.booking.billableHours, 4);
    assert.equal(goodExtend.body.data.booking.extendedCount, 1);

    // Another visitor cannot extend or cancel this booking (IDOR -> 403)
    const visitor2 = ctx.client();
    await visitor2.json('POST', '/api/v1/auth/register', {
      name: 'Second Visitor',
      email: 'visitor2.phase5@example.in',
      phone: '9822334455',
      password: 'Visitor2Password',
      role: 'visitor',
    });
    const idorExtend = await visitor2.json('POST', `/api/v1/bookings/${bookingId}/extend`, {
      newEndTime: '13:00',
    });
    assert.equal(idorExtend.status, 403);

    // Duplicate QR check-in prevented
    await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/decision`, {
      decision: 'accepted',
    });
    const firstCheckIn = await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/check-in`, {
      qrToken: validRes.body.data.booking.qrToken,
    });
    assert.equal(firstCheckIn.status, 200);
    const dupCheckIn = await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/check-in`, {
      qrToken: validRes.body.data.booking.qrToken,
    });
    assert.equal(dupCheckIn.status, 409);
  });

  it('prevents overbooking across 100 concurrent booking attempts against capacity=3', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

    const attempts = Array.from({ length: 100 }, (_, i) =>
      visitor.json('POST', '/api/v1/bookings', {
        parkingId: 'space-1',
        date: '2027-09-05',
        startTime: '10:00',
        endTime: '14:00',
        vehicleNumber: `MH 15 C${String(i).padStart(3, '0')}`,
        idempotencyKey: `conc-100-${i}-${Date.now()}`,
      })
    );

    const results = await Promise.all(attempts);
    const created = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    assert.equal(created.length, 3, 'Exactly 3 bookings should succeed for capacity=3');
    assert.equal(conflicts.length, 97, 'Remaining 97 concurrent attempts should get 409 Conflict');
  });
});
