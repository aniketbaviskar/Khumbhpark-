import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createTestApp, TestContext } from '../fixtures/testApp.ts';

describe('Integration: RBAC & Ownership Authz Matrix (NFR-13)', () => {
  let ctx: TestContext;

  before(async () => {
    ctx = await createTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  it('enforces role guards across guest, visitor, owner, and admin', async () => {
    const guest = ctx.client();
    const visitor = ctx.client();
    const owner1 = ctx.client();
    const owner2 = ctx.client();
    const admin = ctx.client();

    assert.equal(await visitor.login('ramesh.k@example.in', 'Kumbh2027!'), 200);
    assert.equal(await owner1.login('sunita.d@example.in', 'Kumbh2027!'), 200);
    assert.equal(await owner2.login('prakash.m@example.in', 'Kumbh2027!'), 200);
    assert.equal(await admin.login('imran.admin@kumbhpark.in', 'Admin2027!'), 200);

    // 1. Unauthenticated guest -> 401 on all protected routes
    assert.equal((await guest.json('GET', '/api/v1/bookings/me')).status, 401);
    assert.equal((await guest.json('GET', '/api/v1/owner/listings')).status, 401);
    assert.equal((await guest.json('GET', '/api/v1/admin/overview')).status, 401);
    assert.equal((await guest.json('GET', '/api/v1/notifications')).status, 401);

    // 2. Visitor cannot access owner or admin routes -> 403
    assert.equal((await visitor.json('GET', '/api/v1/owner/listings')).status, 403);
    assert.equal((await visitor.json('GET', '/api/v1/owner/bookings')).status, 403);
    assert.equal((await visitor.json('GET', '/api/v1/admin/overview')).status, 403);

    // 3. Owner cannot book parking or access visitor/admin routes -> 403
    assert.equal(
      (
        await owner1.json('POST', '/api/v1/bookings', {
          parkingId: 'space-2',
          date: '2027-08-20',
          startTime: '08:00',
          endTime: '11:00',
          vehicleNumber: 'MH 15 AA 1111',
          idempotencyKey: 'owner-book-attempt',
        })
      ).status,
      403
    );
    assert.equal((await owner1.json('GET', '/api/v1/bookings/me')).status, 403);
    assert.equal((await owner1.json('GET', '/api/v1/admin/users')).status, 403);

    // 4. Admin cannot book parking or use owner listing portal -> 403
    assert.equal(
      (
        await admin.json('POST', '/api/v1/bookings', {
          parkingId: 'space-1',
          date: '2027-08-20',
          startTime: '08:00',
          endTime: '11:00',
          vehicleNumber: 'MH 15 AA 2222',
          idempotencyKey: 'admin-book-attempt',
        })
      ).status,
      403
    );
    assert.equal((await admin.json('GET', '/api/v1/owner/listings')).status, 403);

    // 5. Cross-owner isolation (L3/L4): owner2 cannot modify owner1's listing or decide owner1's booking
    assert.equal(
      (
        await owner2.json('PUT', '/api/v1/owner/listings/space-1', {
          title: 'Hijacked',
          area: 'Panchavati',
          description: 'Trying to edit another owner listing',
          vehicleType: 'car',
          pricePerHour: 100,
          capacity: 5,
        })
      ).status,
      403
    );
    assert.equal(
      (await owner2.json('PATCH', '/api/v1/owner/listings/space-1/availability')).status,
      403
    );
    assert.equal((await owner2.json('DELETE', '/api/v1/owner/listings/space-1')).status, 403);
    // book-4 belongs to space-1 (owner1)
    assert.equal(
      (
        await owner2.json('POST', '/api/v1/owner/bookings/book-4/decision', {
          decision: 'accepted',
        })
      ).status,
      403
    );

    // 6. Cross-visitor isolation: visitor2 cannot cancel visitor1's booking
    const visitor2 = ctx.client();
    assert.equal(await visitor2.login('anjali.j@example.in', 'Kumbh2027!'), 200);
    assert.equal((await visitor2.json('POST', '/api/v1/bookings/book-2/cancel')).status, 403);

    // 7. Verify denied ownership attempts were recorded in audit log
    const auditRes = await admin.json<{ data: { auditLogs: Array<{ action: string }> } }>(
      'GET',
      '/api/v1/admin/audit-logs'
    );
    assert.equal(auditRes.status, 200);
    const deniedEvents = auditRes.body.data.auditLogs.filter(
      (a) => a.action === 'authz.ownership_denied'
    );
    assert.ok(deniedEvents.length >= 2);
  });
});
