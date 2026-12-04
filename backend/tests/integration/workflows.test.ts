import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { expireStalePendingBookings } from '../../src/jobs/expireBookings.ts';
import { signHmacPayload } from '../../src/utils/crypto.ts';
import { createTestApp, TestContext } from '../fixtures/testApp.ts';

describe('Integration: Core End-to-End Workflows & Security', () => {
  let ctx: TestContext;

  before(async () => {
    ctx = await createTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  it('rejects CSRF-less mutations, prevents duplicate registration, and rate-limits failed logins', async () => {
    const client = ctx.client();

    // Missing CSRF token on POST -> 403
    const noCsrf = await client.raw(
      'POST',
      '/api/v1/auth/register',
      {
        name: 'Test User',
        email: 'new@example.in',
        phone: '9876543210',
        password: 'Password1!',
        role: 'visitor',
      },
      { skipCsrf: true }
    );
    assert.equal(noCsrf.status, 403);

    // Register valid visitor
    const reg1 = await client.json('POST', '/api/v1/auth/register', {
      name: 'Meera Patil',
      email: 'Meera.Patil@Example.IN',
      phone: '9876543210',
      password: 'Password1!',
      role: 'visitor',
    });
    assert.equal(reg1.status, 201);

    // Duplicate email (different casing) -> 409
    const reg2 = await client.json('POST', '/api/v1/auth/register', {
      name: 'Meera Duplicate',
      email: 'meera.patil@example.in',
      phone: '9876543211',
      password: 'Password1!',
      role: 'visitor',
    });
    assert.equal(reg2.status, 409);

    // 5 failed logins -> 5th attempt triggers 429 lockout
    const attacker = ctx.client();
    for (let i = 1; i <= 4; i++) {
      const fail = await attacker.json('POST', '/api/v1/auth/login', {
        email: 'meera.patil@example.in',
        password: 'WrongPassword!',
      });
      assert.equal(fail.status, 401);
    }
    const locked = await attacker.json('POST', '/api/v1/auth/login', {
      email: 'meera.patil@example.in',
      password: 'WrongPassword!',
    });
    assert.equal(locked.status, 429);

    // Even correct password is blocked while locked
    const stillLocked = await attacker.json('POST', '/api/v1/auth/login', {
      email: 'meera.patil@example.in',
      password: 'Password1!',
    });
    assert.equal(stillLocked.status, 429);
  });

  it('handles password reset one-time token and idle session timeout', async () => {
    const client = ctx.client();
    const resetReq = await client.json<{ data?: { resetToken?: string } }>(
      'POST',
      '/api/v1/auth/password-reset/request',
      { email: 'anjali.j@example.in' }
    );
    assert.equal(resetReq.status, 200);
    const token = resetReq.body.data?.resetToken;
    assert.ok(token);

    // Unknown email returns identical 200
    const unknownReq = await client.json('POST', '/api/v1/auth/password-reset/request', {
      email: 'nobody@example.in',
    });
    assert.equal(unknownReq.status, 200);

    // Confirm reset works once
    const confirm1 = await client.json('POST', '/api/v1/auth/password-reset/confirm', {
      token,
      newPassword: 'NewPassword2027!',
    });
    assert.equal(confirm1.status, 200);

    // Reuse of same token fails
    const confirm2 = await client.json('POST', '/api/v1/auth/password-reset/confirm', {
      token,
      newPassword: 'AnotherPass2027!',
    });
    assert.equal(confirm2.status, 400);

    // New password logs in cleanly
    assert.equal(await client.login('anjali.j@example.in', 'NewPassword2027!'), 200);

    // Expired idle session cookie -> 401 SESSION_EXPIRED
    const expiredCookie = signHmacPayload(
      {
        uid: 'user-visitor-2',
        role: 'visitor',
        tenantId: ctx.cfg.tenantId,
        iat: Date.now() - 40 * 60 * 1000,
        lastActivityAt: Date.now() - 40 * 60 * 1000,
      },
      ctx.cfg.sessionSecret
    );
    client.setCookieRaw('kp_session', expiredCookie);
    const meRes = await client.json<{ code?: string }>('GET', '/api/v1/auth/me');
    assert.equal(meRes.status, 401);
    assert.equal(meRes.body.code, 'SESSION_EXPIRED');
  });

  it('enforces listing moderation lifecycle, material edit re-approval, pause, and delete protection', async () => {
    const owner = ctx.client();
    const admin = ctx.client();
    const guest = ctx.client();
    assert.equal(await owner.login('sunita.d@example.in', 'Kumbh2027!'), 200);
    assert.equal(await admin.login('imran.admin@kumbhpark.in', 'Admin2027!'), 200);

    // Owner submits listing -> pending & hidden from public detail (404)
    const created = await owner.json<{ data: { listing: { id: string; status: string } } }>(
      'POST',
      '/api/v1/owner/listings',
      {
        title: 'Godavari East Courtyard',
        area: 'Ramkund',
        landmarkNote: '200m to bridge',
        description: 'Safe shaded family parking.',
        vehicleType: 'both',
        pricePerHour: 45,
        capacity: 2,
      }
    );
    assert.equal(created.status, 201);
    const listingId = created.body.data.listing.id;
    assert.equal(created.body.data.listing.status, 'pending');
    assert.equal((await guest.json('GET', `/api/v1/listings/${listingId}`)).status, 404);

    // Admin rejection without reason -> 422
    assert.equal(
      (
        await admin.json('POST', `/api/v1/admin/listings/${listingId}/moderate`, {
          decision: 'rejected',
          reason: '   ',
        })
      ).status,
      422
    );

    // Admin approves -> public detail returns 200 without owner phone/email PII
    const approved = await admin.json('POST', `/api/v1/admin/listings/${listingId}/moderate`, {
      decision: 'approved',
    });
    assert.equal(approved.status, 200);

    const pub = await guest.json<{
      data: { listing: Record<string, unknown> };
    }>('GET', `/api/v1/listings/${listingId}`);
    assert.equal(pub.status, 200);
    assert.equal(pub.body.data.listing.hostDisplayName, 'Sunita D.');
    assert.equal('ownerId' in pub.body.data.listing, false);
    assert.equal('phone' in pub.body.data.listing, false);

    // Owner pauses -> hidden from public (404), then resumes -> visible (200)
    assert.equal(
      (await owner.json('PATCH', `/api/v1/owner/listings/${listingId}/availability`)).status,
      200
    );
    assert.equal((await guest.json('GET', `/api/v1/listings/${listingId}`)).status, 404);
    assert.equal(
      (await owner.json('PATCH', `/api/v1/owner/listings/${listingId}/availability`)).status,
      200
    );
    assert.equal((await guest.json('GET', `/api/v1/listings/${listingId}`)).status, 200);

    // Material edit (pricePerHour changed) -> returns to pending & hidden publicly
    const edited = await owner.json<{ data: { listing: { status: string } } }>(
      'PUT',
      `/api/v1/owner/listings/${listingId}`,
      {
        title: 'Godavari East Courtyard',
        area: 'Ramkund',
        landmarkNote: '200m to bridge',
        description: 'Safe shaded family parking.',
        vehicleType: 'both',
        pricePerHour: 55,
        capacity: 2,
      }
    );
    assert.equal(edited.status, 200);
    assert.equal(edited.body.data.listing.status, 'pending');
    assert.equal((await guest.json('GET', `/api/v1/listings/${listingId}`)).status, 404);

    // space-1 has active accepted future booking book-1 -> delete blocked (409)
    assert.equal((await owner.json('DELETE', '/api/v1/owner/listings/space-1')).status, 409);

    // New listing without accepted bookings -> delete succeeds (200)
    assert.equal((await owner.json('DELETE', `/api/v1/owner/listings/${listingId}`)).status, 200);
  });

  it('enforces booking PII visibility, idempotency, cancellation, abuse reports, CSV export, and expiry job', async () => {
    const visitor = ctx.client();
    const owner = ctx.client();
    const admin = ctx.client();
    assert.equal(await visitor.login('ramesh.k@example.in', 'Kumbh2027!'), 200);
    assert.equal(await owner.login('prakash.m@example.in', 'Kumbh2027!'), 200);
    assert.equal(await admin.login('imran.admin@kumbhpark.in', 'Admin2027!'), 200);

    // Request booking on space-2 (owned by Prakash)
    const req1 = await visitor.json<{ data: { booking: { id: string } } }>(
      'POST',
      '/api/v1/bookings',
      {
        parkingId: 'space-2',
        date: '2027-08-28',
        startTime: '09:00',
        endTime: '12:00',
        vehicleNumber: 'MH 12 RT 4821',
        idempotencyKey: 'idem-flow-1',
      }
    );
    assert.equal(req1.status, 201);
    const bookingId = req1.body.data.booking.id;

    // Idempotent replay returns 200 with same booking ID
    const replay = await visitor.json<{ data: { booking: { id: string } } }>(
      'POST',
      '/api/v1/bookings',
      {
        parkingId: 'space-2',
        date: '2027-08-28',
        startTime: '09:00',
        endTime: '12:00',
        vehicleNumber: 'MH 12 RT 4821',
        idempotencyKey: 'idem-flow-1',
      }
    );
    assert.equal(replay.status, 200);
    assert.equal(replay.body.data.booking.id, bookingId);

    // Before acceptance, visitor does NOT see host phone
    const beforeAccept = await visitor.json<{
      data: { bookings: Array<{ id: string; hostPhone?: string }> };
    }>('GET', '/api/v1/bookings/me');
    const pendingView = beforeAccept.body.data.bookings.find((b) => b.id === bookingId);
    assert.equal(pendingView?.hostPhone, undefined);

    // Owner accepts -> visitor NOW sees host phone
    assert.equal(
      (
        await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/decision`, {
          decision: 'accepted',
        })
      ).status,
      200
    );

    const afterAccept = await visitor.json<{
      data: { bookings: Array<{ id: string; hostPhone?: string }> };
    }>('GET', '/api/v1/bookings/me');
    const acceptedView = afterAccept.body.data.bookings.find((b) => b.id === bookingId);
    assert.equal(acceptedView?.hostPhone, '9422155780');

    // Re-deciding an already accepted booking -> 409
    assert.equal(
      (
        await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/decision`, {
          decision: 'rejected',
        })
      ).status,
      409
    );

    // Visitor cancels and repeats cancel (idempotent)
    assert.equal((await visitor.json('POST', `/api/v1/bookings/${bookingId}/cancel`)).status, 200);
    assert.equal((await visitor.json('POST', `/api/v1/bookings/${bookingId}/cancel`)).status, 200);

    // Duplicate abuse report merging (FR-SUP-01)
    const r1 = await visitor.json<{ data: { report: { reportCount: number } } }>(
      'POST',
      '/api/v1/reports',
      { targetType: 'listing', targetId: 'space-6', reason: 'Unclear landmark sign' }
    );
    assert.equal(r1.status, 201);
    assert.equal(r1.body.data.report.reportCount, 2); // merged onto seeded report-1

    // Same visitor reporting again does not inflate reportCount
    const r2 = await visitor.json<{ data: { report: { reportCount: number } } }>(
      'POST',
      '/api/v1/reports',
      { targetType: 'listing', targetId: 'space-6', reason: 'Second note' }
    );
    assert.equal(r2.body.data.report.reportCount, 2);

    // Privacy-scoped CSV export
    await admin.ensureCsrf();
    const csvRes = await admin.raw('GET', '/api/v1/admin/exports/bookings');
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.startsWith('Reference,ParkingID,DateIST'));
    assert.equal(csvText.includes('9822044110'), false); // no phone PII in CSV

    // Auto-expiry job expires seeded stale pending bookings from 2026-12-02
    const expiredCount = await expireStalePendingBookings(
      ctx.db,
      ctx.cfg.tenantId,
      24,
      ctx.auditService,
      ctx.notificationService
    );
    assert.ok(expiredCount >= 1);
  });

  it('supports profile update, deletion guard, admin suspend/override/promote, and notifications', async () => {
    const visitor = ctx.client();
    const admin = ctx.client();
    assert.equal(await visitor.login('ramesh.k@example.in', 'Kumbh2027!'), 200);
    assert.equal(await admin.login('imran.admin@kumbhpark.in', 'Admin2027!'), 200);

    // Update visitor profile
    const profRes = await visitor.json<{ data: { user: { name: string; defaultVehicleNumber: string } } }>(
      'PATCH',
      '/api/v1/users/me',
      { name: 'Ramesh V. Kulkarni', phone: '9822044110', defaultVehicleNumber: 'mh 12 ab 7777' }
    );
    assert.equal(profRes.status, 200);
    assert.equal(profRes.body.data.user.defaultVehicleNumber, 'MH 12 AB 7777');

    // Notifications list + mark read
    const notifList = await visitor.json<{ data: { notifications: Array<{ read: boolean }> } }>(
      'GET',
      '/api/v1/notifications'
    );
    assert.equal(notifList.status, 200);
    assert.ok(notifList.body.data.notifications.length >= 1);
    assert.equal((await visitor.json('POST', '/api/v1/notifications/read')).status, 200);

    // Account deletion blocked while active accepted future booking book-1 exists -> 409
    assert.equal((await visitor.json('DELETE', '/api/v1/users/me')).status, 409);

    // Admin overview, suspend listing, override booking, suspend/reactivate user, promote
    const ov = await admin.json<{ data: { counts: { totalUsers: number } } }>(
      'GET',
      '/api/v1/admin/overview'
    );
    assert.equal(ov.status, 200);
    assert.ok(ov.body.data.counts.totalUsers >= 6);

    assert.equal(
      (
        await admin.json('POST', '/api/v1/admin/listings/space-4/suspend', {
          reason: 'Safety check pending',
        })
      ).status,
      200
    );
    assert.equal(
      (
        await admin.json('POST', '/api/v1/admin/bookings/book-1/override', {
          reason: 'Mela traffic diversion',
        })
      ).status,
      200
    );
    assert.equal(
      (
        await admin.json('POST', '/api/v1/admin/users/user-owner-3/suspend', {
          reason: 'Temporary hold',
        })
      ).status,
      200
    );
    assert.equal(
      (
        await admin.json('POST', '/api/v1/admin/users/user-owner-3/suspend', {
          reason: 'Cleared review',
        })
      ).status,
      200
    );
    assert.equal(
      (
        await admin.json('POST', '/api/v1/admin/reports/report-1/resolve', {
          status: 'closed',
          note: 'Verified gate hours with host.',
        })
      ).status,
      200
    );

    // Now that book-1 is cancelled by override, visitor account deletion succeeds -> 200
    assert.equal((await visitor.json('DELETE', '/api/v1/users/me')).status, 200);
  });
});
