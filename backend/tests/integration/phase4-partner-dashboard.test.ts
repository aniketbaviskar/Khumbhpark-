import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createTestApp, TestContext } from '../fixtures/testApp.ts';

interface ApiJson<T = Record<string, unknown>> {
  success: boolean;
  message?: string;
  data: T;
}

describe('Integration: Phase 4 Parking Partner Dashboard, Availability, QR Check-In/Out & Earnings', () => {
  let ctx: TestContext;

  before(async () => {
    ctx = await createTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  it('registers owner, creates & edits extended property, and blocks self-approval', async () => {
    const owner = ctx.client();
    const regRes = await owner.json<ApiJson<{ user: { id: string; role: string } }>>(
      'POST',
      '/api/v1/auth/register',
      {
        name: 'Ganesh Shinde',
        email: 'ganesh.partner@example.in',
        phone: '9822112233',
        password: 'PartnerPassword123',
        role: 'owner',
      }
    );
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.data.user.role, 'owner');

    const createRes = await owner.json<ApiJson<{ listing: { id: string; status: string; capacity: number } }>>(
      'POST',
      '/api/v1/owner/listings',
      {
        title: 'Trimbak Road Courtyard',
        area: 'Trimbak Road',
        landmarkNote: 'Near Mahamarg Junction',
        description: 'Paved residential courtyard with CCTV and night lighting.',
        vehicleType: 'both',
        pricePerHour: 50,
        capacity: 4,
        propertyType: 'residential',
        carCapacity: 2,
        bikeCapacity: 4,
        suvCapacity: 1,
        minHours: 2,
        maxHours: 12,
        facilities: { cctv: true, lighting: true, covered: true },
        status: 'approved', // must be ignored; owners cannot self-approve
      }
    );
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.listing.status, 'pending');
    const listingId = createRes.body.data.listing.id;

    const editRes = await owner.json<ApiJson<{ listing: { capacity: number; status: string } }>>(
      'PUT',
      `/api/v1/owner/listings/${listingId}`,
      {
        title: 'Trimbak Road Courtyard Updated',
        area: 'Trimbak Road',
        landmarkNote: 'Near Mahamarg Junction',
        description: 'Paved residential courtyard with CCTV, lighting, and drinking water.',
        vehicleType: 'both',
        pricePerHour: 50,
        capacity: 5,
      }
    );
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.listing.capacity, 5);
    assert.equal(editRes.body.data.listing.status, 'pending');
  });

  it('prevents cross-owner IDOR and unauthorized access to partner endpoints', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });
    const visitorDash = await visitor.json('GET', '/api/v1/owner/dashboard');
    assert.equal(visitorDash.status, 403);

    // Register a second owner and verify cross-owner IDOR on space-1 returns 403
    const owner2 = ctx.client();
    const reg2 = await owner2.json('POST', '/api/v1/auth/register', {
      name: 'Other Partner',
      email: 'other.partner@example.in',
      phone: '9822998877',
      password: 'OtherPassword123',
      role: 'owner',
    });
    assert.equal(reg2.status, 201);
    const idorDocs = await owner2.json('GET', '/api/v1/owner/listings/space-1/documents');
    assert.equal(idorDocs.status, 403);

    const idorSchedule = await owner2.json('PATCH', '/api/v1/owner/listings/space-1/schedule', {
      availabilitySchedule: {
        openTime: '06:00',
        closeTime: '22:00',
        weeklyDays: ['Mon', 'Tue'],
        blockedDates: [],
      },
    });
    assert.equal(idorSchedule.status, 403);
  });

  it('protects confirmed bookings during schedule updates and computes backend earnings on QR check-in/out', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

    const reqRes = await visitor.json<
      ApiJson<{ booking: { id: string; qrToken: string; estimatedAmountInr: number } }>
    >('POST', '/api/v1/bookings', {
      parkingId: 'space-1',
      date: '2027-08-22',
      startTime: '08:00',
      endTime: '12:00',
      vehicleNumber: 'MH 15 KP 2027',
      idempotencyKey: `phase4-test-${Date.now()}`,
    });
    assert.equal(reqRes.status, 201);
    const bookingId = reqRes.body.data.booking.id;
    const qrToken = reqRes.body.data.booking.qrToken;
    assert.ok(qrToken && qrToken.startsWith('KPQR-'));

    const owner = ctx.client();
    await owner.json('POST', '/api/v1/auth/demo-login', { role: 'owner' });

    const acceptRes = await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/decision`, {
      decision: 'accepted',
    });
    assert.equal(acceptRes.status, 200);

    // Blocking a date with a confirmed reservation must fail with 409
    const blockConflict = await owner.json('PATCH', '/api/v1/owner/listings/space-1/schedule', {
      availabilitySchedule: {
        openTime: '06:00',
        closeTime: '22:00',
        weeklyDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        blockedDates: ['2027-08-22'],
      },
    });
    assert.equal(blockConflict.status, 409);

    // Invalid QR token must fail
    const badQrRes = await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/check-in`, {
      qrToken: 'KPQR-WRONG',
    });
    assert.equal(badQrRes.status, 422);

    // Valid QR check-in
    const checkInRes = await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/check-in`, {
      qrToken,
    });
    assert.equal(checkInRes.status, 200);

    // Check-out calculates commission and net earnings on backend
    const checkOutRes = await owner.json<
      ApiJson<{ booking: { status: string; commissionInr: number; netOwnerInr: number } }>
    >('POST', `/api/v1/owner/bookings/${bookingId}/check-out`);
    assert.equal(checkOutRes.status, 200);
    assert.equal(checkOutRes.body.data.booking.status, 'completed');
    assert.ok(checkOutRes.body.data.booking.netOwnerInr > 0);

    // Owner profile masks payout UPI and bank account
    await owner.json('PUT', '/api/v1/owner/profile', {
      propertyType: 'residential',
      payoutUpi: 'sunitadeshmukh@okicici',
      bankAccountNumber: '123456789012',
    });
    const profRes = await owner.json<
      ApiJson<{ profile: { payoutUpi: string; bankAccountLast4: string } }>
    >('GET', '/api/v1/owner/profile');
    assert.equal(profRes.status, 200);
    assert.equal(profRes.body.data.profile.bankAccountLast4, '9012');
    assert.ok(profRes.body.data.profile.payoutUpi.includes('***@okicici'));

    const dashRes = await owner.json<
      ApiJson<{
        kpis: { totalProperties: number };
        financials: { grossEarningsInr: number; platformCommissionInr: number; netEarningsInr: number };
      }>
    >('GET', '/api/v1/owner/dashboard');
    assert.equal(dashRes.status, 200);
    assert.ok(dashRes.body.data.kpis.totalProperties >= 1);
    assert.equal(
      dashRes.body.data.financials.netEarningsInr,
      dashRes.body.data.financials.grossEarningsInr -
        dashRes.body.data.financials.platformCommissionInr
    );
  });
});
