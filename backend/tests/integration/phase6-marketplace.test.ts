import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { createTestApp, TestContext } from '../fixtures/testApp.ts';

interface ApiJson<T = Record<string, unknown>> {
  success: boolean;
  message?: string;
  data: T;
}

describe('Integration: Phase 6 Payments, Duplicate Guard, Reviews, Support & Admin Operations', () => {
  let ctx: TestContext;

  before(async () => {
    ctx = await createTestApp({
      razorpayWebhookSecret: 'test_webhook_secret_for_hmac_verification',
    });
  });

  after(async () => {
    await ctx.close();
  });

  it('prevents duplicate overlapping bookings for the same vehicle on the same listing', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

    const first = await visitor.json('POST', '/api/v1/bookings', {
      parkingId: 'space-1',
      date: '2027-09-10',
      startTime: '08:00',
      endTime: '11:00',
      vehicleNumber: 'MH 15 DUP 1111',
      idempotencyKey: `dup-1-${Date.now()}`,
    });
    assert.equal(first.status, 201);

    const dupOverlap = await visitor.json('POST', '/api/v1/bookings', {
      parkingId: 'space-1',
      date: '2027-09-10',
      startTime: '10:00',
      endTime: '12:00',
      vehicleNumber: 'MH 15 DUP 1111',
      idempotencyKey: `dup-2-${Date.now()}`,
    });
    assert.equal(dupOverlap.status, 409);

    // Adjacent window for the same vehicle is allowed
    const adjacent = await visitor.json('POST', '/api/v1/bookings', {
      parkingId: 'space-1',
      date: '2027-09-10',
      startTime: '11:00',
      endTime: '13:00',
      vehicleNumber: 'MH 15 DUP 1111',
      idempotencyKey: `dup-adj-${Date.now()}`,
    });
    assert.equal(adjacent.status, 201);
  });

  it('creates sandbox payment order, verifies capture, enforces IDOR, and refunds on cancel', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

    const bookRes = await visitor.json<ApiJson<{ booking: { id: string } }>>(
      'POST',
      '/api/v1/bookings',
      {
        parkingId: 'space-1',
        date: '2027-09-11',
        startTime: '09:00',
        endTime: '11:00',
        vehicleNumber: 'MH 15 PAY 2027',
        idempotencyKey: `pay-book-${Date.now()}`,
      }
    );
    assert.equal(bookRes.status, 201);
    const bookingId = bookRes.body.data.booking.id;

    const orderRes = await visitor.json<
      ApiJson<{ payment: { providerOrderId: string }; gatewayMode: string }>
    >('POST', '/api/v1/payments/orders', { bookingId });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.body.data.gatewayMode, 'sandbox');
    const orderId = orderRes.body.data.payment.providerOrderId;

    // Another visitor cannot verify payment for this order (IDOR -> 403)
    const otherVisitor = ctx.client();
    await otherVisitor.json('POST', '/api/v1/auth/register', {
      name: 'Other Visitor',
      email: 'other.pay@example.in',
      phone: '9822445566',
      password: 'OtherPassword123',
      role: 'visitor',
    });
    const idorVerify = await otherVisitor.json('POST', '/api/v1/payments/verify', {
      bookingId,
      orderId,
      paymentId: 'pay_test_idor',
    });
    assert.equal(idorVerify.status, 403);

    // Owner visitor verifies capture
    const verifyRes = await visitor.json<ApiJson<{ payment: { status: string } }>>(
      'POST',
      '/api/v1/payments/verify',
      {
        bookingId,
        orderId,
        paymentId: 'pay_test_ok_1',
      }
    );
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.payment.status, 'captured');

    // Cancel booking -> marks booking paymentStatus as refunded
    const cancelRes = await visitor.json<
      ApiJson<{ booking: { status: string; paymentStatus: string } }>
    >('POST', `/api/v1/bookings/${bookingId}/cancel`);
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.booking.status, 'cancelled');
    assert.equal(cancelRes.body.data.booking.paymentStatus, 'refunded');
  });

  it('verifies Razorpay webhook HMAC signature without CSRF and rejects forged webhooks', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

    const bookRes = await visitor.json<ApiJson<{ booking: { id: string } }>>(
      'POST',
      '/api/v1/bookings',
      {
        parkingId: 'space-1',
        date: '2027-09-12',
        startTime: '09:00',
        endTime: '11:00',
        vehicleNumber: 'MH 15 WHK 3030',
        idempotencyKey: `whk-book-${Date.now()}`,
      }
    );
    const bookingId = bookRes.body.data.booking.id;
    const orderRes = await visitor.json<ApiJson<{ payment: { providerOrderId: string } }>>(
      'POST',
      '/api/v1/payments/orders',
      { bookingId }
    );
    const orderId = orderRes.body.data.payment.providerOrderId;

    const webhookPayload = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_whk_1', order_id: orderId } } },
    });

    const badWebhook = await fetch(`${ctx.baseUrl}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': 'invalid_sig',
      },
      body: webhookPayload,
    });
    assert.equal(badWebhook.status, 401);

    const validSig = crypto
      .createHmac('sha256', 'test_webhook_secret_for_hmac_verification')
      .update(webhookPayload)
      .digest('hex');

    const okWebhook = await fetch(`${ctx.baseUrl}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': validSig,
      },
      body: webhookPayload,
    });
    assert.equal(okWebhook.status, 200);
  });

  it('supports verified booking reviews and reflects rating stats in listing lookup', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

    const bookRes = await visitor.json<ApiJson<{ booking: { id: string } }>>(
      'POST',
      '/api/v1/bookings',
      {
        parkingId: 'space-1',
        date: '2027-09-14',
        startTime: '08:00',
        endTime: '10:00',
        vehicleNumber: 'MH 15 REV 4040',
        idempotencyKey: `rev-book-${Date.now()}`,
      }
    );
    const bookingId = bookRes.body.data.booking.id;

    // Pending booking cannot be reviewed yet
    const pendingRev = await visitor.json('POST', `/api/v1/bookings/${bookingId}/review`, {
      rating: 5,
      comment: 'Great shady courtyard near Ramkund.',
    });
    assert.equal(pendingRev.status, 409);

    const owner = ctx.client();
    await owner.json('POST', '/api/v1/auth/demo-login', { role: 'owner' });
    await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/decision`, {
      decision: 'accepted',
    });

    const revRes = await visitor.json<ApiJson<{ review: { rating: number } }>>(
      'POST',
      `/api/v1/bookings/${bookingId}/review`,
      {
        rating: 5,
        comment: 'Clean gated driveway and helpful host.',
      }
    );
    assert.equal(revRes.status, 201);
    assert.equal(revRes.body.data.review.rating, 5);

    const dupRev = await visitor.json('POST', `/api/v1/bookings/${bookingId}/review`, {
      rating: 4,
      comment: 'Duplicate attempt should fail.',
    });
    assert.equal(dupRev.status, 409);

    const listRev = await ctx.client().json<
      ApiJson<{ averageRating: number; reviewCount: number }>
    >('GET', '/api/v1/listings/space-1/reviews');
    assert.equal(listRev.status, 200);
    assert.equal(listRev.body.data.reviewCount, 1);
    assert.equal(listRev.body.data.averageRating, 5);
  });

  it('persists support messages and enables admin settings, capacity updates, and payouts', async () => {
    const guest = ctx.client();
    const supRes = await guest.json<ApiJson<{ supportMessage: { id: string; referenceCode: string } }>>(
      'POST',
      '/api/v1/support/messages',
      {
        name: 'Pilgrim Devotee',
        email: 'pilgrim@example.in',
        topic: 'booking',
        message: 'Need shuttle guidance from Panchavati parking to Ramkund Ghat.',
      }
    );
    assert.equal(supRes.status, 201);
    assert.ok(supRes.body.data.supportMessage.referenceCode.startsWith('KP-SUP-'));
    const supportId = supRes.body.data.supportMessage.id;

    // Visitor blocked from admin endpoints (403)
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });
    const forbiddenSup = await visitor.json('GET', '/api/v1/admin/support-messages');
    assert.equal(forbiddenSup.status, 403);

    const admin = ctx.client();
    await admin.json('POST', '/api/v1/auth/demo-login', { role: 'admin' });

    const resolveSup = await admin.json<ApiJson<{ supportMessage: { status: string } }>>(
      'POST',
      `/api/v1/admin/support-messages/${supportId}/resolve`,
      {
        status: 'resolved',
        note: 'Shuttle timings shared via email.',
      }
    );
    assert.equal(resolveSup.status, 200);
    assert.equal(resolveSup.body.data.supportMessage.status, 'resolved');

    // Update platform tax & commission and verify quote reflects tax
    const setRes = await admin.json('PUT', '/api/v1/admin/settings', {
      commissionBps: 1000,
      taxBps: 1800,
      bookingHoldMinutes: 15,
      cancellationFreeHours: 4,
    });
    assert.equal(setRes.status, 200);

    const quoteRes = await visitor.json<
      ApiJson<{ pricing: { baseAmountInr: number; taxInr: number; totalAmountInr: number } }>
    >('POST', '/api/v1/bookings/quote', {
      parkingId: 'space-1',
      date: '2027-09-20',
      startTime: '08:00',
      endTime: '10:00',
      vehicleCategory: 'car',
    });
    assert.equal(quoteRes.status, 200);
    assert.ok(quoteRes.body.data.pricing.taxInr > 0);
    assert.equal(
      quoteRes.body.data.pricing.totalAmountInr,
      quoteRes.body.data.pricing.baseAmountInr + quoteRes.body.data.pricing.taxInr
    );

    // Admin updates capacity and settles payout
    const capRes = await admin.json<ApiJson<{ listing: { capacity: number } }>>(
      'PATCH',
      '/api/v1/admin/listings/space-1/capacity',
      {
        capacity: 5,
        reason: 'Verified additional compound bays.',
      }
    );
    assert.equal(capRes.status, 200);
    assert.equal(capRes.body.data.listing.capacity, 5);

    const payoutRes = await admin.json<ApiJson<{ payout: { amountInr: number; status: string } }>>(
      'POST',
      '/api/v1/admin/payouts',
      {
        ownerId: 'user-owner-1',
        amountInr: 450,
        referenceNote: 'UTR-TEST-2027-01',
      }
    );
    assert.equal(payoutRes.status, 201);
    assert.equal(payoutRes.body.data.payout.status, 'completed');
  });

  it('sets hasReview on visitor bookings, blocks paid booking extension and cancelled payment capture', async () => {
    const visitor = ctx.client();
    await visitor.json('POST', '/api/v1/auth/demo-login', { role: 'visitor' });

    const bookRes = await visitor.json<ApiJson<{ booking: { id: string } }>>(
      'POST',
      '/api/v1/bookings',
      {
        parkingId: 'space-1',
        date: '2027-09-25',
        startTime: '08:00',
        endTime: '10:00',
        vehicleNumber: 'MH 15 HR 9999',
        idempotencyKey: `hr-${Date.now()}`,
      }
    );
    assert.equal(bookRes.status, 201);
    const bookingId = bookRes.body.data.booking.id;

    // Extend unpaid booking -> commissionInr updates
    const extUnpaid = await visitor.json<
      ApiJson<{ booking: { billableHours: number; commissionInr: number; netOwnerInr: number } }>
    >('POST', `/api/v1/bookings/${bookingId}/extend`, { newEndTime: '11:00' });
    assert.equal(extUnpaid.status, 200);
    assert.equal(extUnpaid.body.data.booking.billableHours, 3);
    assert.ok(extUnpaid.body.data.booking.commissionInr > 0);

    // Pay for booking
    const orderRes = await visitor.json<ApiJson<{ payment: { providerOrderId: string } }>>(
      'POST',
      '/api/v1/payments/orders',
      { bookingId }
    );
    const orderId = orderRes.body.data.payment.providerOrderId;
    const verifyRes = await visitor.json('POST', '/api/v1/payments/verify', {
      bookingId,
      orderId,
      paymentId: 'pay_hr_1',
    });
    assert.equal(verifyRes.status, 200);

    // Extending paid booking is blocked
    const extPaid = await visitor.json('POST', `/api/v1/bookings/${bookingId}/extend`, {
      newEndTime: '12:00',
    });
    assert.equal(extPaid.status, 409);

    // Accept + check-in + check-out -> completed -> admin override blocked
    const owner = ctx.client();
    await owner.json('POST', '/api/v1/auth/demo-login', { role: 'owner' });
    await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/decision`, { decision: 'accepted' });
    await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/check-in`, {});
    await owner.json('POST', `/api/v1/owner/bookings/${bookingId}/check-out`, {});

    const admin = ctx.client();
    await admin.json('POST', '/api/v1/auth/demo-login', { role: 'admin' });
    const overrideCompleted = await admin.json('POST', `/api/v1/admin/bookings/${bookingId}/override`, {
      reason: 'Should not override completed booking',
    });
    assert.equal(overrideCompleted.status, 409);

    // Visitor submits review -> GET /bookings/me reports hasReview = true
    await visitor.json('POST', `/api/v1/bookings/${bookingId}/review`, {
      rating: 5,
      comment: 'Verified hasReview persistence check.',
    });
    const mine = await visitor.json<ApiJson<{ bookings: Array<{ id: string; hasReview?: boolean }> }>>(
      'GET',
      '/api/v1/bookings/me'
    );
    const found = mine.body.data.bookings.find((b) => b.id === bookingId);
    assert.equal(found?.hasReview, true);

    // Cancelled booking cannot capture a previously created payment order
    const book2 = await visitor.json<ApiJson<{ booking: { id: string } }>>('POST', '/api/v1/bookings', {
      parkingId: 'space-1',
      date: '2027-09-26',
      startTime: '08:00',
      endTime: '10:00',
      vehicleNumber: 'MH 15 CAN 8888',
      idempotencyKey: `can-${Date.now()}`,
    });
    const b2Id = book2.body.data.booking.id;
    const ord2 = await visitor.json<ApiJson<{ payment: { providerOrderId: string } }>>(
      'POST',
      '/api/v1/payments/orders',
      { bookingId: b2Id }
    );
    await visitor.json('POST', `/api/v1/bookings/${b2Id}/cancel`, {});
    const capCancelled = await visitor.json('POST', '/api/v1/payments/verify', {
      bookingId: b2Id,
      orderId: ord2.body.data.payment.providerOrderId,
      paymentId: 'pay_cancelled_race',
    });
    assert.equal(capCancelled.status, 409);
  });
});
