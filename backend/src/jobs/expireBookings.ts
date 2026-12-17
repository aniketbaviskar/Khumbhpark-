import { DatabaseClient } from '../config/database.ts';
import { logger } from '../config/logger.ts';
import { Actor } from '../models/types.ts';
import { bookingRepository } from '../repositories/bookingRepository.ts';
import { AuditService } from '../services/auditService.ts';
import { NotificationService } from '../services/notificationService.ts';

export async function expireStalePendingBookings(
  db: DatabaseClient,
  tenantId: string,
  expiryHours: number,
  auditService: AuditService,
  notificationService: NotificationService
): Promise<number> {
  const holdExpired = await bookingRepository.expireStaleHolds(
    db,
    tenantId,
    new Date().toISOString()
  );
  const cutoffIso = new Date(Date.now() - expiryHours * 3600 * 1000).toISOString();
  const stale = await bookingRepository.findStalePending(db, tenantId, cutoffIso);
  if (stale.length === 0) return holdExpired;

  const systemActor: Actor = {
    id: 'system-expiry-job',
    role: 'admin',
    tenantId,
    name: 'Booking Expiry Job',
    requestId: `job-expiry-${Date.now()}`,
  };

  let expiredCount = 0;
  for (const booking of stale) {
    await db.withTransaction(async (tx) => {
      const locked = await bookingRepository.findById(tx, tenantId, booking.id, true);
      if (!locked || locked.status !== 'pending') return;

      await bookingRepository.updateStatus(
        tx,
        tenantId,
        locked.id,
        'expired',
        `Auto-expired after ${expiryHours}h without owner decision.`
      );

      await auditService.record(tx, systemActor, {
        action: 'booking.expired',
        targetType: 'booking',
        targetId: locked.id,
        targetLabel: locked.referenceCode,
        oldValue: 'pending',
        newValue: 'expired',
        reason: `Exceeded ${expiryHours}h pending window.`,
      });

      await notificationService.pushInApp(tx, tenantId, {
        userId: locked.visitorId,
        title: `Booking request expired · ${locked.referenceCode}`,
        message: 'Your pending request expired after the response window elapsed. Please search for another available space.',
        variant: 'warning',
      });

      expiredCount += 1;
    });

    notificationService.enqueueEmail({
      eventType: 'BookingExpired',
      recipientUserId: booking.visitorId,
      subject: `Booking expired · ${booking.referenceCode}`,
      summary: 'Pending request expired and slot was released.',
      requestId: systemActor.requestId,
    });
  }

  if (expiredCount > 0) {
    logger.info('expired_stale_bookings', { tenantId, expiredCount });
  }
  return expiredCount;
}
