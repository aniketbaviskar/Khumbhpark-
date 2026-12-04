import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createTestApp, TestContext } from '../fixtures/testApp.ts';

describe('Integration: Booking Concurrency Protection (NFR-05)', () => {
  let ctx: TestContext;

  before(async () => {
    ctx = await createTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  it('prevents double-booking across 50 parallel booking requests for capacity=3', async () => {
    // space-1 has capacity = 3. Date 2027-08-25 has zero pre-existing bookings.
    const clients = await Promise.all(
      Array.from({ length: 50 }, async (_, idx) => {
        const c = ctx.client();
        const email = idx % 2 === 0 ? 'ramesh.k@example.in' : 'anjali.j@example.in';
        const loginStatus = await c.login(email, 'Kumbh2027!');
        assert.equal(loginStatus, 200);
        await c.ensureCsrf();
        return c;
      })
    );

    const results = await Promise.all(
      clients.map((c, idx) =>
        c.json('POST', '/api/v1/bookings', {
          parkingId: 'space-1',
          date: '2027-08-25',
          startTime: '08:00',
          endTime: '12:00',
          vehicleNumber: `MH 15 CC ${String(1000 + idx)}`,
          idempotencyKey: `conc-req-${idx}`,
        })
      )
    );

    const created = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    assert.equal(created.length, 3, `Expected exactly 3 bookings created, got ${created.length}`);
    assert.equal(conflicts.length, 47, `Expected 47 conflict rejections, got ${conflicts.length}`);

    // Verify slot availability reports 0 remaining capacity
    const avail = await clients[0].json<{
      data: { available: boolean; remainingCapacity: number };
    }>(
      'GET',
      '/api/v1/listings/space-1/availability?date=2027-08-25&startTime=08:00&endTime=12:00'
    );
    assert.equal(avail.status, 200);
    assert.equal(avail.body.data.available, false);
    assert.equal(avail.body.data.remainingCapacity, 0);

    // Adjacent slot (12:00 to 15:00) must still succeed
    const adjacent = await clients[0].json('POST', '/api/v1/bookings', {
      parkingId: 'space-1',
      date: '2027-08-25',
      startTime: '12:00',
      endTime: '15:00',
      vehicleNumber: 'MH 15 AD 9999',
      idempotencyKey: 'adj-slot-ok',
    });
    assert.equal(adjacent.status, 201);
  });
});
