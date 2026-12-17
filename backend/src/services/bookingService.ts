import crypto from 'crypto';
import { DatabaseClient } from '../config/database.ts';
import { Actor, Booking, PricingSnapshot, VehicleCategory } from '../models/types.ts';
import {
  OwnerBookingView,
  VisitorBookingView,
  bookingRepository,
} from '../repositories/bookingRepository.ts';
import { listingRepository } from '../repositories/listingRepository.ts';
import { ownerProfileRepository } from '../repositories/ownerProfileRepository.ts';
import { paymentRepository } from '../repositories/paymentRepository.ts';
import { userRepository } from '../repositories/userRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { computeHoursBetween, isFutureBookingEndIST, toMinutes } from '../utils/time.ts';
import { AuditService } from './auditService.ts';
import { NotificationService } from './notificationService.ts';
import { calculateServerPricing, validateScheduleAndCapacity } from './pricingEngine.ts';

export class BookingService {
  private readonly db: DatabaseClient;
  private readonly auditService: AuditService;
  private readonly notificationService: NotificationService;

  constructor(
    db: DatabaseClient,
    auditService: AuditService,
    notificationService: NotificationService
  ) {
    this.db = db;
    this.auditService = auditService;
    this.notificationService = notificationService;
  }

  async listForVisitor(actor: Actor): Promise<VisitorBookingView[]> {
    return bookingRepository.listByVisitor(this.db, actor);
  }

  async listForOwner(actor: Actor): Promise<OwnerBookingView[]> {
    return bookingRepository.listForOwner(this.db, actor);
  }

  async quoteBooking(
    tenantId: string,
    input: {
      parkingId: string;
      date: string;
      startTime: string;
      endTime: string;
      vehicleCategory?: VehicleCategory;
    }
  ): Promise<{
    available: boolean;
    remainingCapacity: number;
    reason?: string;
    pricing: PricingSnapshot | null;
  }> {
    const space = await listingRepository.findById(this.db, tenantId, input.parkingId);
    if (!space || space.status !== 'approved' || !space.available || space.suspendedByAdmin) {
      return {
        available: false,
        remainingCapacity: 0,
        reason: 'This parking space is not available for booking.',
        pricing: null,
      };
    }

    const vehicleCategory = input.vehicleCategory || 'car';
    const scheduleCheck = validateScheduleAndCapacity(
      space,
      input.date,
      input.startTime,
      input.endTime,
      vehicleCategory
    );
    if (scheduleCheck.reason || scheduleCheck.effectiveCapacity <= 0) {
      return {
        available: false,
        remainingCapacity: 0,
        reason: scheduleCheck.reason || 'Unavailable for this schedule.',
        pricing: null,
      };
    }

    const settings = await ownerProfileRepository.getPlatformSettings(this.db, tenantId);
    const pricing = calculateServerPricing({
      space,
      date: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
      vehicleCategory,
      commissionBps: settings.commissionBps,
      taxBps: settings.taxBps,
    });

    const overlappingCount = await bookingRepository.countOverlapping(
      this.db,
      tenantId,
      space.id,
      input.date,
      input.startTime,
      input.endTime,
      ['pending', 'accepted']
    );
    const remainingCapacity = Math.max(0, scheduleCheck.effectiveCapacity - overlappingCount);

    return {
      available: remainingCapacity > 0,
      remainingCapacity,
      reason:
        remainingCapacity === 0
          ? `All ${scheduleCheck.effectiveCapacity} slot(s) are already booked or held during this window.`
          : undefined,
      pricing,
    };
  }

  async requestBooking(
    actor: Actor,
    input: {
      parkingId: string;
      date: string;
      startTime: string;
      endTime: string;
      vehicleNumber: string;
      idempotencyKey: string;
      vehicleCategory?: VehicleCategory;
      holdMinutes?: number;
    }
  ): Promise<{ booking: Booking; idempotentReplay: boolean }> {
    if (actor.role !== 'visitor') {
      throw AppError.forbidden(
        'Only Visitor accounts can request bookings. Owners and Admins cannot book spaces.'
      );
    }

    const existingIdempotent = await bookingRepository.findByIdempotencyKey(
      this.db,
      actor.tenantId,
      input.idempotencyKey
    );
    if (existingIdempotent) {
      if (existingIdempotent.visitorId !== actor.id) {
        throw AppError.conflict('Idempotency key already used by another request.');
      }
      return { booking: existingIdempotent, idempotentReplay: true };
    }

    const vehicleCategory: VehicleCategory = input.vehicleCategory || 'car';
    const settings = await ownerProfileRepository.getPlatformSettings(this.db, actor.tenantId);
    const holdMinutes = input.holdMinutes ?? settings.bookingHoldMinutes;

    const result = await this.db.withTransaction(async (tx) => {
      // Re-check idempotency inside transaction lock
      const replayInsideTx = await bookingRepository.findByIdempotencyKey(
        tx,
        actor.tenantId,
        input.idempotencyKey
      );
      if (replayInsideTx) {
        return { booking: replayInsideTx, ownerId: '', title: '', idempotentReplay: true };
      }

      // Lock parking space row (FOR UPDATE in MySQL; serialized txn in SQLite)
      const space = await listingRepository.findById(tx, actor.tenantId, input.parkingId, true);
      if (!space || space.status !== 'approved' || !space.available || space.suspendedByAdmin) {
        throw AppError.notFound('This parking space is not available for booking.');
      }
      const owner = await userRepository.findById(tx, actor.tenantId, space.ownerId);
      if (!owner || owner.status !== 'active') {
        throw AppError.notFound('This parking space is not available for booking.');
      }
      if (space.ownerId === actor.id) {
        throw AppError.forbidden('Owners cannot book their own listing.');
      }

      const scheduleCheck = validateScheduleAndCapacity(
        space,
        input.date,
        input.startTime,
        input.endTime,
        vehicleCategory
      );
      if (scheduleCheck.reason || scheduleCheck.effectiveCapacity <= 0) {
        throw AppError.conflict(scheduleCheck.reason || 'Space is unavailable for this schedule.');
      }

      const txSettings = await ownerProfileRepository.getPlatformSettings(tx, actor.tenantId);
      const pricing = calculateServerPricing({
        space,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        vehicleCategory,
        commissionBps: txSettings.commissionBps,
        taxBps: txSettings.taxBps,
      });

      const hasDupVehicle = await bookingRepository.hasDuplicateVehicleOverlap(
        tx,
        actor.tenantId,
        space.id,
        input.date,
        input.startTime,
        input.endTime,
        input.vehicleNumber
      );
      if (hasDupVehicle) {
        throw AppError.conflict(
          `Vehicle ${input.vehicleNumber} already has an active overlapping booking or hold at this parking space for ${input.date} (${input.startTime}–${input.endTime}).`
        );
      }

      const overlappingCount = await bookingRepository.countOverlapping(
        tx,
        actor.tenantId,
        space.id,
        input.date,
        input.startTime,
        input.endTime,
        ['pending', 'accepted']
      );

      if (overlappingCount >= scheduleCheck.effectiveCapacity) {
        throw AppError.conflict(
          `All ${scheduleCheck.effectiveCapacity} slot(s) are already booked or held during this window. Try an adjacent time slot.`
        );
      }

      const refNum = crypto.randomInt(1000, 9999);
      const refSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
      const nowMs = Date.now();
      const newBooking: Booking = {
        id: generateId('book'),
        tenantId: actor.tenantId,
        referenceCode: `KP-2027-${refNum}${refSuffix}`,
        parkingId: space.id,
        visitorId: actor.id,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        vehicleNumber: input.vehicleNumber,
        status: 'pending',
        estimatedAmountInr: pricing.totalAmountInr,
        flaggedForAdminReview: false,
        idempotencyKey: input.idempotencyKey,
        qrToken: `KPQR-${crypto.randomBytes(10).toString('hex')}`,
        paymentStatus: 'pending',
        commissionInr: pricing.commissionInr,
        netOwnerInr: Math.max(0, pricing.baseAmountInr - pricing.commissionInr),
        vehicleCategory,
        billableHours: pricing.billableHours,
        holdExpiresAt: new Date(nowMs + holdMinutes * 60 * 1000).toISOString(),
        pricingSnapshot: pricing,
        extendedCount: 0,
        createdAt: new Date(nowMs).toISOString(),
      };

      await bookingRepository.create(tx, actor, newBooking);

      await this.auditService.record(tx, actor, {
        action: 'booking.requested',
        targetType: 'booking',
        targetId: newBooking.id,
        targetLabel: `${newBooking.referenceCode} (${space.title})`,
        newValue: 'pending',
      });

      await this.notificationService.pushInApp(tx, actor.tenantId, {
        userId: space.ownerId,
        title: 'New booking request',
        message: `${actor.name} requested ${space.title} for ${input.date} (${input.startTime}–${input.endTime}).`,
        variant: 'info',
      });

      return {
        booking: newBooking,
        ownerId: space.ownerId,
        title: space.title,
        idempotentReplay: false,
      };
    });

    if (!result.idempotentReplay) {
      this.notificationService.enqueueEmail({
        eventType: 'BookingRequested',
        recipientUserId: result.ownerId,
        subject: `New booking request · ${result.title}`,
        summary: `Request ${result.booking.referenceCode} received for ${result.booking.date}.`,
        requestId: actor.requestId,
      });
    }

    return { booking: result.booking, idempotentReplay: result.idempotentReplay };
  }

  async cancelByVisitor(
    actor: Actor,
    bookingId: string
  ): Promise<{ booking: Booking; alreadyCancelled: boolean }> {
    const preCheck = await bookingRepository.findById(this.db, actor.tenantId, bookingId);
    if (!preCheck) {
      throw AppError.notFound('Booking not found.');
    }
    if (preCheck.visitorId !== actor.id) {
      await this.auditService.record(this.db, actor, {
        action: 'authz.ownership_denied',
        targetType: 'booking',
        targetId: bookingId,
        targetLabel: preCheck.referenceCode,
        reason: 'Visitor attempted to cancel another visitor’s booking.',
      });
      throw AppError.forbidden('You can only cancel your own bookings.');
    }

    const result = await this.db.withTransaction(async (tx) => {
      const booking = await bookingRepository.findById(tx, actor.tenantId, bookingId, true);
      if (!booking) throw AppError.notFound('Booking not found.');

      if (booking.status === 'cancelled') {
        return { booking, alreadyCancelled: true, ownerId: '', title: '' };
      }
      if (booking.status !== 'pending' && booking.status !== 'accepted') {
        throw AppError.conflict(`Cannot cancel a ${booking.status} booking.`);
      }
      if (!isFutureBookingEndIST(booking.date, booking.endTime)) {
        throw AppError.validation('Past bookings cannot be cancelled.');
      }

      const space = await listingRepository.findById(tx, actor.tenantId, booking.parkingId);
      let updated = await bookingRepository.updateStatus(
        tx,
        actor.tenantId,
        booking.id,
        'cancelled'
      );
      if (!updated) throw AppError.notFound('Booking not found.');

      if (booking.paymentStatus === 'paid') {
        await paymentRepository.markRefundedByBooking(tx, actor.tenantId, booking.id);
        updated = (await bookingRepository.updatePaymentStatus(tx, actor.tenantId, booking.id, 'refunded')) ?? updated;
      }

      await this.auditService.record(tx, actor, {
        action: 'booking.cancelled',
        targetType: 'booking',
        targetId: booking.id,
        targetLabel: booking.referenceCode,
        oldValue: booking.status,
        newValue: 'cancelled',
      });

      if (space) {
        await this.notificationService.pushInApp(tx, actor.tenantId, {
          userId: space.ownerId,
          title: 'Booking cancelled by visitor',
          message: `Request ${booking.referenceCode} for ${space.title} was cancelled and the slot is released.`,
          variant: 'info',
        });
      }

      return {
        booking: updated,
        alreadyCancelled: false,
        ownerId: space?.ownerId || '',
        title: space?.title || '',
      };
    });

    if (!result.alreadyCancelled && result.ownerId) {
      this.notificationService.enqueueEmail({
        eventType: 'BookingDecided',
        recipientUserId: result.ownerId,
        subject: `Booking cancelled · ${result.booking.referenceCode}`,
        summary: `Visitor cancelled request for ${result.title}.`,
        requestId: actor.requestId,
      });
    }

    return { booking: result.booking, alreadyCancelled: result.alreadyCancelled };
  }

  async decideByOwner(
    actor: Actor,
    bookingId: string,
    decision: 'accepted' | 'rejected',
    reason?: string
  ): Promise<Booking> {
    const preBooking = await bookingRepository.findById(this.db, actor.tenantId, bookingId);
    if (!preBooking) {
      throw AppError.notFound('Booking not found.');
    }
    const preSpace = await listingRepository.findById(this.db, actor.tenantId, preBooking.parkingId);
    if (!preSpace || preSpace.ownerId !== actor.id) {
      await this.auditService.record(this.db, actor, {
        action: 'authz.ownership_denied',
        targetType: 'booking',
        targetId: bookingId,
        targetLabel: preBooking.referenceCode,
        reason: 'Attempted decision on another owner’s listing.',
      });
      throw AppError.forbidden('Forbidden: you do not own this listing.');
    }

    const decided = await this.db.withTransaction(async (tx) => {
      const booking = await bookingRepository.findById(tx, actor.tenantId, bookingId, true);
      if (!booking) throw AppError.notFound('Booking not found.');

      const space = await listingRepository.findById(tx, actor.tenantId, booking.parkingId, true);
      if (!space || space.ownerId !== actor.id) {
        throw AppError.forbidden('Forbidden: you do not own this listing.');
      }

      if (booking.status !== 'pending') {
        throw AppError.conflict('Request is no longer pending.');
      }

      if (decision === 'accepted') {
        const acceptedOverlaps = await bookingRepository.countOverlapping(
          tx,
          actor.tenantId,
          space.id,
          booking.date,
          booking.startTime,
          booking.endTime,
          ['accepted'],
          booking.id
        );
        if (acceptedOverlaps >= space.capacity) {
          throw AppError.conflict(
            `Cannot accept: listing capacity (${space.capacity}) is already reached by accepted bookings for this time window.`
          );
        }
      }

      const cleanReason = reason?.trim() || undefined;
      const updated = await bookingRepository.updateStatus(
        tx,
        actor.tenantId,
        booking.id,
        decision,
        cleanReason
      );
      if (!updated) throw AppError.notFound('Booking not found.');

      await this.auditService.record(tx, actor, {
        action: `booking.${decision}`,
        targetType: 'booking',
        targetId: booking.id,
        targetLabel: `${booking.referenceCode} (${space.title})`,
        oldValue: 'pending',
        newValue: decision,
        reason: cleanReason,
      });

      await this.notificationService.pushInApp(tx, actor.tenantId, {
        userId: booking.visitorId,
        title:
          decision === 'accepted'
            ? `Booking accepted · ${booking.referenceCode}`
            : `Booking declined · ${space.title}`,
        message:
          decision === 'accepted'
            ? `${space.title} confirmed your slot on ${booking.date}. View host contact details in My Bookings.`
            : `Your request for ${space.title} was declined.${cleanReason ? ` Note: ${cleanReason}` : ''}`,
        variant: decision === 'accepted' ? 'success' : 'warning',
      });

      return { updated, title: space.title };
    });

    this.notificationService.enqueueEmail({
      eventType: 'BookingDecided',
      recipientUserId: decided.updated.visitorId,
      subject:
        decision === 'accepted'
          ? `Booking accepted · ${decided.updated.referenceCode}`
          : `Booking declined · ${decided.title}`,
      summary: `Your booking request status is now ${decision}.`,
      requestId: actor.requestId,
    });

    return decided.updated;
  }

  async checkInByOwner(actor: Actor, bookingId: string, qrToken?: string): Promise<Booking> {
    if (actor.role !== 'owner') {
      throw AppError.forbidden('Only Parking Owners can check in vehicles.');
    }
    return this.db.withTransaction(async (tx) => {
      const booking = await bookingRepository.findById(tx, actor.tenantId, bookingId, true);
      if (!booking) throw AppError.notFound('Booking not found.');

      const space = await listingRepository.findById(tx, actor.tenantId, booking.parkingId);
      if (!space || space.ownerId !== actor.id) {
        throw AppError.forbidden('Forbidden: you do not own the listing for this booking.');
      }
      if (booking.status !== 'accepted') {
        throw AppError.conflict('Only accepted bookings can be checked in.');
      }
      if (booking.checkedInAt) {
        throw AppError.conflict('Vehicle is already checked in.');
      }
      if (qrToken && booking.qrToken && qrToken.trim() !== booking.qrToken) {
        throw AppError.validation('Invalid QR check-in token for this booking.');
      }

      const checkedInAt = new Date().toISOString();
      const updated = await bookingRepository.recordCheckIn(tx, actor.tenantId, booking.id, checkedInAt);
      if (!updated) throw AppError.notFound('Booking not found.');

      await this.auditService.record(tx, actor, {
        action: 'booking.checked_in',
        targetType: 'booking',
        targetId: booking.id,
        targetLabel: `${booking.referenceCode} (${space.title})`,
        newValue: checkedInAt,
      });
      await this.notificationService.pushInApp(tx, actor.tenantId, {
        userId: booking.visitorId,
        title: `Checked in · ${booking.referenceCode}`,
        message: `Your vehicle (${booking.vehicleNumber}) was checked in at ${space.title}.`,
        variant: 'info',
      });
      return updated;
    });
  }

  async checkOutByOwner(actor: Actor, bookingId: string): Promise<Booking> {
    if (actor.role !== 'owner') {
      throw AppError.forbidden('Only Parking Owners can check out vehicles.');
    }
    return this.db.withTransaction(async (tx) => {
      const booking = await bookingRepository.findById(tx, actor.tenantId, bookingId, true);
      if (!booking) throw AppError.notFound('Booking not found.');

      const space = await listingRepository.findById(tx, actor.tenantId, booking.parkingId);
      if (!space || space.ownerId !== actor.id) {
        throw AppError.forbidden('Forbidden: you do not own the listing for this booking.');
      }
      if (booking.status !== 'accepted' || !booking.checkedInAt) {
        throw AppError.conflict('Vehicle must be checked in before check-out.');
      }
      if (booking.checkedOutAt) {
        throw AppError.conflict('Vehicle is already checked out.');
      }

      const commissionBps = await ownerProfileRepository.getCommissionBps(tx, actor.tenantId);
      const gross = booking.estimatedAmountInr;
      const commissionInr = Math.round((gross * commissionBps) / 10000);
      const netOwnerInr = Math.max(0, gross - commissionInr);

      const checkedOutAt = new Date().toISOString();
      const updated = await bookingRepository.recordCheckOut(
        tx,
        actor.tenantId,
        booking.id,
        checkedOutAt,
        commissionInr,
        netOwnerInr
      );
      if (!updated) throw AppError.notFound('Booking not found.');

      await this.auditService.record(tx, actor, {
        action: 'booking.checked_out',
        targetType: 'booking',
        targetId: booking.id,
        targetLabel: `${booking.referenceCode} (${space.title})`,
        oldValue: 'accepted',
        newValue: 'completed',
      });
      await this.notificationService.pushInApp(tx, actor.tenantId, {
        userId: booking.visitorId,
        title: `Checked out · ${booking.referenceCode}`,
        message: `Thank you for parking at ${space.title}. Your session is now marked completed.`,
        variant: 'success',
      });
      return updated;
    });
  }

  async extendBookingByVisitor(
    actor: Actor,
    bookingId: string,
    newEndTime: string
  ): Promise<Booking> {
    if (actor.role !== 'visitor') {
      throw AppError.forbidden('Only Visitor accounts can extend their bookings.');
    }
    if (Number.isNaN(toMinutes(newEndTime))) {
      throw AppError.validation('New departure time must be in HH:MM format.');
    }

    return this.db.withTransaction(async (tx) => {
      const booking = await bookingRepository.findById(tx, actor.tenantId, bookingId, true);
      if (!booking) throw AppError.notFound('Booking not found.');
      if (booking.visitorId !== actor.id) {
        throw AppError.forbidden('Forbidden: you can only extend your own bookings.');
      }
      if (booking.status !== 'accepted' && booking.status !== 'pending') {
        throw AppError.conflict('Only pending or accepted bookings can be extended.');
      }
      if (booking.checkedOutAt) {
        throw AppError.conflict('Checked-out bookings cannot be extended.');
      }
      if (!isFutureBookingEndIST(booking.date, booking.endTime)) {
        throw AppError.validation('Past bookings cannot be extended.');
      }
      if (booking.paymentStatus === 'paid') {
        throw AppError.conflict(
          'Paid bookings cannot be extended directly. Please book an adjacent time slot for additional hours.'
        );
      }
      if (toMinutes(newEndTime) <= toMinutes(booking.endTime)) {
        throw AppError.validation('New departure time must be later than current departure time.');
      }

      const space = await listingRepository.findById(tx, actor.tenantId, booking.parkingId, true);
      if (!space || space.status !== 'approved' || !space.available || space.suspendedByAdmin) {
        throw AppError.conflict('Parking space is no longer available for extensions.');
      }

      const category = booking.vehicleCategory || 'car';
      const scheduleCheck = validateScheduleAndCapacity(
        space,
        booking.date,
        booking.startTime,
        newEndTime,
        category
      );
      if (scheduleCheck.reason || scheduleCheck.effectiveCapacity <= 0) {
        throw AppError.conflict(
          scheduleCheck.reason || 'Extended time is outside operating hours.'
        );
      }

      const overlappingExtra = await bookingRepository.countOverlapping(
        tx,
        actor.tenantId,
        space.id,
        booking.date,
        booking.endTime,
        newEndTime,
        ['pending', 'accepted'],
        booking.id
      );

      if (overlappingExtra >= scheduleCheck.effectiveCapacity) {
        throw AppError.conflict(
          'Cannot extend booking: capacity is full during the additional hours.'
        );
      }

      // Preserve locked hourly rate from original snapshot when available
      const txSettings = await ownerProfileRepository.getPlatformSettings(tx, actor.tenantId);
      const snapshotPricing = calculateServerPricing({
        space: booking.pricingSnapshot
          ? { ...space, pricePerHour: booking.pricingSnapshot.hourlyRateInr }
          : space,
        date: booking.date,
        startTime: booking.startTime,
        endTime: newEndTime,
        vehicleCategory: category,
        commissionBps: txSettings.commissionBps,
        taxBps: booking.pricingSnapshot?.taxBps ?? txSettings.taxBps,
      });

      const updated = await bookingRepository.updateExtension(
        tx,
        actor.tenantId,
        booking.id,
        newEndTime,
        snapshotPricing.billableHours,
        snapshotPricing.totalAmountInr,
        snapshotPricing,
        (booking.extendedCount ?? 0) + 1,
        snapshotPricing.commissionInr,
        Math.max(0, snapshotPricing.baseAmountInr - snapshotPricing.commissionInr)
      );
      if (!updated) throw AppError.notFound('Booking not found.');

      await this.auditService.record(tx, actor, {
        action: 'booking.extended',
        targetType: 'booking',
        targetId: booking.id,
        targetLabel: `${booking.referenceCode} (${space.title})`,
        oldValue: booking.endTime,
        newValue: newEndTime,
      });

      await this.notificationService.pushInApp(tx, actor.tenantId, {
        userId: space.ownerId,
        title: `Booking extended · ${booking.referenceCode}`,
        message: `${actor.name} extended ${space.title} on ${booking.date} until ${newEndTime}.`,
        variant: 'info',
      });

      return updated;
    });
  }
}
