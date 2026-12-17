import crypto from 'crypto';
import { DatabaseClient } from '../config/database.ts';
import { EnvConfig } from '../config/env.ts';
import { Actor, PaymentRecord } from '../models/types.ts';
import { bookingRepository } from '../repositories/bookingRepository.ts';
import { paymentRepository } from '../repositories/paymentRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { AuditService } from './auditService.ts';
import { NotificationService } from './notificationService.ts';

export class PaymentService {
  private readonly db: DatabaseClient;
  private readonly cfg: EnvConfig;
  private readonly auditService: AuditService;
  private readonly notificationService: NotificationService;

  constructor(
    db: DatabaseClient,
    cfg: EnvConfig,
    auditService: AuditService,
    notificationService: NotificationService
  ) {
    this.db = db;
    this.cfg = cfg;
    this.auditService = auditService;
    this.notificationService = notificationService;
  }

  private hasLiveRazorpay(): boolean {
    return Boolean(this.cfg.razorpayKeyId && this.cfg.razorpayKeySecret);
  }

  async createOrder(
    actor: Actor,
    bookingId: string
  ): Promise<{
    payment: PaymentRecord;
    gatewayMode: 'razorpay' | 'sandbox';
    razorpayKeyId?: string;
  }> {
    if (actor.role !== 'visitor') {
      throw AppError.forbidden('Only Visitor accounts can initiate booking payments.');
    }

    const booking = await bookingRepository.findById(this.db, actor.tenantId, bookingId);
    if (!booking) {
      throw AppError.notFound('Booking not found.');
    }
    if (booking.visitorId !== actor.id) {
      throw AppError.forbidden('You can only pay for your own bookings.');
    }
    if (booking.status === 'cancelled' || booking.status === 'rejected' || booking.status === 'expired') {
      throw AppError.conflict(`Cannot pay for a ${booking.status} booking.`);
    }
    if (booking.paymentStatus === 'paid') {
      throw AppError.conflict('This booking is already paid.');
    }

    const existing = await paymentRepository.findLatestByBookingId(this.db, actor.tenantId, booking.id);
    if (
      existing &&
      existing.status === 'created' &&
      existing.totalAmountInr === booking.estimatedAmountInr
    ) {
      return {
        payment: existing,
        gatewayMode: existing.provider === 'razorpay' ? 'razorpay' : 'sandbox',
        razorpayKeyId: existing.provider === 'razorpay' ? this.cfg.razorpayKeyId : undefined,
      };
    }

    const snapshot = booking.pricingSnapshot;
    const baseAmountInr = snapshot?.baseAmountInr ?? booking.estimatedAmountInr;
    const commissionInr = snapshot?.commissionInr ?? booking.commissionInr ?? 0;
    const taxInr = snapshot?.taxInr ?? 0;
    const totalAmountInr = booking.estimatedAmountInr;

    let provider: PaymentRecord['provider'] = 'sandbox';
    let providerOrderId = `order_kp_sandbox_${crypto.randomBytes(8).toString('hex')}`;

    if (this.hasLiveRazorpay()) {
      provider = 'razorpay';
      const authHeader = Buffer.from(
        `${this.cfg.razorpayKeyId}:${this.cfg.razorpayKeySecret}`
      ).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: totalAmountInr * 100,
          currency: 'INR',
          receipt: booking.referenceCode,
          notes: {
            tenantId: actor.tenantId,
            bookingId: booking.id,
          },
        }),
      });
      if (!rzpRes.ok) {
        throw new AppError(502, 'Unable to create Razorpay payment order.', 'PAYMENT_GATEWAY_ERROR');
      }
      const orderJson = (await rzpRes.json()) as { id?: string };
      if (!orderJson.id) {
        throw new AppError(502, 'Invalid order response from Razorpay.', 'PAYMENT_GATEWAY_ERROR');
      }
      providerOrderId = orderJson.id;
    } else if (this.cfg.nodeEnv === 'production') {
      throw new AppError(
        503,
        'Online payments require RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in production.',
        'PAYMENT_GATEWAY_UNCONFIGURED'
      );
    }

    const nowIso = new Date().toISOString();
    const record: PaymentRecord = {
      id: generateId('pay'),
      tenantId: actor.tenantId,
      bookingId: booking.id,
      visitorId: actor.id,
      provider,
      providerOrderId,
      baseAmountInr,
      commissionInr,
      taxInr,
      totalAmountInr,
      currency: 'INR',
      status: 'created',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await paymentRepository.create(this.db, record);

    await this.auditService.record(this.db, actor, {
      action: 'payment.order_created',
      targetType: 'booking',
      targetId: booking.id,
      targetLabel: booking.referenceCode,
      newValue: providerOrderId,
    });

    return {
      payment: record,
      gatewayMode: provider === 'razorpay' ? 'razorpay' : 'sandbox',
      razorpayKeyId: provider === 'razorpay' ? this.cfg.razorpayKeyId : undefined,
    };
  }

  async verifyAndCapture(
    actor: Actor,
    input: {
      bookingId: string;
      orderId: string;
      paymentId: string;
      signature?: string;
    }
  ): Promise<{ payment: PaymentRecord; alreadyCaptured: boolean }> {
    if (actor.role !== 'visitor') {
      throw AppError.forbidden('Only Visitor accounts can verify booking payments.');
    }

    return this.db.withTransaction(async (tx) => {
      const payment = await paymentRepository.findByOrderId(tx, actor.tenantId, input.orderId);
      if (!payment || payment.bookingId !== input.bookingId) {
        throw AppError.notFound('Payment order not found for this booking.');
      }
      if (payment.visitorId !== actor.id) {
        throw AppError.forbidden('Forbidden: you cannot verify another visitor’s payment.');
      }
      if (payment.status === 'captured') {
        return { payment, alreadyCaptured: true };
      }

      if (payment.provider === 'razorpay') {
        if (!this.cfg.razorpayKeySecret || !input.signature) {
          throw AppError.validation('Payment signature is required.');
        }
        const expected = crypto
          .createHmac('sha256', this.cfg.razorpayKeySecret)
          .update(`${input.orderId}|${input.paymentId}`)
          .digest('hex');
        const sigBuf = Buffer.from(input.signature, 'utf8');
        const expBuf = Buffer.from(expected, 'utf8');
        if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
          throw AppError.unauthorized('Invalid payment signature.', 'PAYMENT_SIGNATURE_INVALID');
        }
      } else if (this.cfg.nodeEnv === 'production') {
        throw new AppError(
          503,
          'Sandbox payment capture is disabled in production.',
          'PAYMENT_GATEWAY_UNCONFIGURED'
        );
      }

      const booking = await bookingRepository.findById(tx, actor.tenantId, payment.bookingId, true);
      if (!booking) throw AppError.notFound('Booking not found.');
      if (
        booking.status === 'cancelled' ||
        booking.status === 'rejected' ||
        booking.status === 'expired'
      ) {
        throw AppError.conflict(`Cannot capture payment for a ${booking.status} booking.`);
      }

      const captured = await paymentRepository.markCaptured(
        tx,
        actor.tenantId,
        payment.id,
        input.paymentId || `pay_kp_sandbox_${crypto.randomBytes(6).toString('hex')}`
      );
      if (!captured) throw AppError.notFound('Payment record not found.');

      await bookingRepository.updatePaymentStatus(tx, actor.tenantId, booking.id, 'paid');

      await this.auditService.record(tx, actor, {
        action: 'payment.captured',
        targetType: 'booking',
        targetId: booking.id,
        targetLabel: booking.referenceCode,
        oldValue: payment.status,
        newValue: 'captured',
      });

      await this.notificationService.pushInApp(tx, actor.tenantId, {
        userId: actor.id,
        title: `Payment confirmed · ${booking.referenceCode}`,
        message: `₹${captured.totalAmountInr} received for booking ${booking.referenceCode}.`,
        variant: 'success',
      });

      return { payment: captured, alreadyCaptured: false };
    });
  }

  async handleWebhook(
    rawBody: string,
    signatureHeader: string,
    payload: Record<string, unknown>
  ): Promise<{ processed: boolean; event?: string }> {
    if (!this.cfg.razorpayWebhookSecret) {
      throw new AppError(
        503,
        'RAZORPAY_WEBHOOK_SECRET is not configured.',
        'WEBHOOK_UNCONFIGURED'
      );
    }

    const expected = crypto
      .createHmac('sha256', this.cfg.razorpayWebhookSecret)
      .update(rawBody)
      .digest('hex');
    const providedBuf = Buffer.from(signatureHeader || '', 'utf8');
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      throw AppError.unauthorized('Invalid webhook signature.', 'WEBHOOK_SIGNATURE_INVALID');
    }

    const event = typeof payload.event === 'string' ? payload.event : '';
    const entity = (
      (payload.payload as Record<string, unknown> | undefined)?.payment as
        | { entity?: Record<string, unknown> }
        | undefined
    )?.entity;

    if (event === 'payment.captured' && entity) {
      const orderId = typeof entity.order_id === 'string' ? entity.order_id : '';
      const paymentId = typeof entity.id === 'string' ? entity.id : '';
      if (!orderId || !paymentId) return { processed: false, event };

      await this.db.withTransaction(async (tx) => {
        const payment = await paymentRepository.findByOrderId(tx, this.cfg.tenantId, orderId);
        if (!payment || payment.status === 'captured') return;
        await paymentRepository.markCaptured(tx, this.cfg.tenantId, payment.id, paymentId);
        await bookingRepository.updatePaymentStatus(tx, this.cfg.tenantId, payment.bookingId, 'paid');
      });
      return { processed: true, event };
    }

    return { processed: false, event };
  }

  async listForVisitor(actor: Actor): Promise<PaymentRecord[]> {
    return paymentRepository.listByVisitor(this.db, actor.tenantId, actor.id);
  }
}
