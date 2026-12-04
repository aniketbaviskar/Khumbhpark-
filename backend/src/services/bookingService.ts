import crypto from 'crypto';
import { DatabaseClient } from '../config/database.ts';
import { Actor, Booking } from '../models/types.ts';
import {
  OwnerBookingView,
  VisitorBookingView,
  bookingRepository,
} from '../repositories/bookingRepository.ts';
import { listingRepository } from '../repositories/listingRepository.ts';
import { userRepository } from '../repositories/userRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { computeHoursBetween, isFutureBookingEndIST } from '../utils/time.ts';
import { AuditService } from './auditService.ts';
import { NotificationService } from './notificationService.ts';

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

  async requestBooking(
    actor: Actor,
    input: {
      parkingId: string;
      date: string;
      startTime: string;
      endTime: string;
      vehicleNumber: string;
      idempotencyKey: string;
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

    const hours = computeHoursBetween(input.startTime, input.endTime);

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

      const overlappingCount = await bookingRepository.countOverlapping(
        tx,
        actor.tenantId,
        space.id,
        input.date,
        input.startTime,
        input.endTime,
        ['pending', 'accepted']
      );

      if (overlappingCount >= space.capacity) {
        throw AppError.conflict(
          `All ${space.capacity} slot(s) are already booked or held during this window. Try an adjacent time slot.`
        );
      }

      const refNum = crypto.randomInt(1000, 9999);
      const refSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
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
        estimatedAmountInr: Math.round(hours * space.pricePerHour),
        flaggedForAdminReview: false,
        idempotencyKey: input.idempotencyKey,
        createdAt: new Date().toISOString(),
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
      const updated = await bookingRepository.updateStatus(
        tx,
        actor.tenantId,
        booking.id,
        'cancelled'
      );
      if (!updated) throw AppError.notFound('Booking not found.');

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
}
