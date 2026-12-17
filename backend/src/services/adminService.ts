import { DatabaseClient } from '../config/database.ts';
import {
  Actor,
  Booking,
  DocumentVerificationStatus,
  OwnerPayout,
  ParkingDocument,
  ParkingSpace,
  PlatformSettings,
  UserDTO,
} from '../models/types.ts';
import { bookingRepository } from '../repositories/bookingRepository.ts';
import { listingRepository } from '../repositories/listingRepository.ts';
import { ownerProfileRepository } from '../repositories/ownerProfileRepository.ts';
import { paymentRepository } from '../repositories/paymentRepository.ts';
import { reportRepository } from '../repositories/reportRepository.ts';
import { supportRepository } from '../repositories/supportRepository.ts';
import { toUserDTO, userRepository } from '../repositories/userRepository.ts';
import { visitorRepository } from '../repositories/visitorRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { AuditService } from './auditService.ts';
import { NotificationService } from './notificationService.ts';

export class AdminService {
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

  async getOverview(actor: Actor) {
    const listings = await listingRepository.listForAdmin(this.db, actor, {});
    const users = await userRepository.listForAdmin(this.db, actor, {});
    const bookings = await bookingRepository.listForAdmin(this.db, actor, {});
    const reports = await reportRepository.listForAdmin(this.db, actor);
    const areas = await listingRepository.listActiveAreas(this.db, actor.tenantId);
    const supportMessages = await supportRepository.listForAdmin(this.db, actor.tenantId);
    const payouts = await ownerProfileRepository.listAllPayouts(this.db, actor.tenantId);

    const pendingListings = listings.filter((s) => s.status === 'pending').length;
    const approvedListings = listings.filter(
      (s) => s.status === 'approved' && !s.suspendedByAdmin
    ).length;
    const acceptedBookings = bookings.filter((b) => b.status === 'accepted').length;
    const openReports = reports.filter((r) => r.status === 'open').length;
    const openSupportMessages = supportMessages.filter((m) => m.status !== 'resolved').length;
    const revenueBookings = bookings.filter(
      (b) => b.status === 'accepted' || b.status === 'completed' || b.paymentStatus === 'paid'
    );
    const gmvInr = revenueBookings.reduce((sum, b) => sum + b.estimatedAmountInr, 0);
    const platformCommissionInr = revenueBookings.reduce(
      (sum, b) => sum + (b.commissionInr ?? 0),
      0
    );
    const paidBookingsCount = bookings.filter((b) => b.paymentStatus === 'paid').length;
    const settledPayoutsInr = payouts
      .filter((p) => p.status === 'completed')
      .reduce((sum, p) => sum + p.amountInr, 0);

    const areaCounts = areas
      .map((a) => ({
        name: a.name,
        total: listings.filter((s) => s.area === a.name).length,
        approved: listings.filter(
          (s) => s.area === a.name && s.status === 'approved' && !s.suspendedByAdmin
        ).length,
      }))
      .filter((x) => x.total > 0);

    return {
      counts: {
        pendingListings,
        approvedListings,
        totalListings: listings.length,
        totalUsers: users.length,
        visitors: users.filter((u) => u.role === 'visitor').length,
        owners: users.filter((u) => u.role === 'owner').length,
        totalBookings: bookings.length,
        acceptedBookings,
        openReports,
        openSupportMessages,
      },
      financials: {
        gmvInr,
        platformCommissionInr,
        paidBookingsCount,
        settledPayoutsInr,
      },
      areaCounts,
    };
  }

  async listListings(actor: Actor, filters: { q?: string; status?: string }) {
    return listingRepository.listForAdmin(this.db, actor, filters);
  }

  async listUsers(actor: Actor, filters: { q?: string; status?: string }) {
    return userRepository.listForAdmin(this.db, actor, filters);
  }

  async listBookings(actor: Actor, filters: { q?: string; status?: string }) {
    return bookingRepository.listForAdmin(this.db, actor, filters);
  }

  async moderateListing(
    actor: Actor,
    listingId: string,
    decision: 'approved' | 'rejected',
    reason?: string
  ): Promise<ParkingSpace> {
    if (decision === 'rejected' && !reason?.trim()) {
      throw AppError.validation('A rejection reason is mandatory.');
    }

    const updated = await this.db.withTransaction(async (tx) => {
      const existing = await listingRepository.findById(tx, actor.tenantId, listingId, true);
      if (!existing || existing.status === 'removed') {
        throw AppError.notFound('Listing not found.');
      }

      const cleanReason = reason?.trim() || 'Approved after moderation check.';
      const saved = await listingRepository.moderateByAdmin(
        tx,
        actor,
        listingId,
        decision,
        decision === 'rejected' ? cleanReason : undefined
      );
      if (!saved) throw AppError.notFound('Listing not found.');

      await this.auditService.record(tx, actor, {
        action: `listing.${decision}`,
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: existing.title,
        oldValue: existing.status,
        newValue: decision,
        reason: cleanReason,
      });

      await this.notificationService.pushInApp(tx, actor.tenantId, {
        userId: existing.ownerId,
        title:
          decision === 'approved'
            ? `Listing approved · ${existing.title}`
            : `Listing rejected · ${existing.title}`,
        message:
          decision === 'approved'
            ? `${existing.title} is now live in public search.`
            : `Reason: ${cleanReason}`,
        variant: decision === 'approved' ? 'success' : 'error',
      });

      return saved;
    });

    this.notificationService.enqueueEmail({
      eventType: 'ListingModerated',
      recipientUserId: updated.ownerId,
      subject: `Listing ${decision} · ${updated.title}`,
      summary:
        decision === 'approved'
          ? 'Your listing is now live.'
          : `Rejection reason: ${updated.rejectionReason}`,
      requestId: actor.requestId,
    });

    return updated;
  }

  async toggleSuspendListing(
    actor: Actor,
    listingId: string,
    reason: string
  ): Promise<ParkingSpace> {
    if (!reason.trim()) {
      throw AppError.validation('Reason is required for listing suspension/reactivation.');
    }

    return this.db.withTransaction(async (tx) => {
      const existing = await listingRepository.findById(tx, actor.tenantId, listingId, true);
      if (!existing || existing.status === 'removed') {
        throw AppError.notFound('Listing not found.');
      }

      const nextSuspended = !existing.suspendedByAdmin;
      const saved = await listingRepository.setSuspendedByAdmin(
        tx,
        actor,
        listingId,
        nextSuspended
      );
      if (!saved) throw AppError.notFound('Listing not found.');

      if (nextSuspended) {
        await bookingRepository.flagAcceptedFutureForListing(tx, actor.tenantId, listingId);
      }

      await this.auditService.record(tx, actor, {
        action: nextSuspended ? 'listing.suspended' : 'listing.reactivated',
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: existing.title,
        oldValue: String(existing.suspendedByAdmin),
        newValue: String(nextSuspended),
        reason: reason.trim(),
      });

      return saved;
    });
  }

  async toggleSuspendUser(actor: Actor, userId: string, reason: string): Promise<UserDTO> {
    if (userId === actor.id) {
      throw AppError.validation('You cannot suspend your own active admin account.');
    }
    if (!reason.trim()) {
      throw AppError.validation('A reason is required to suspend or reactivate a user.');
    }

    return this.db.withTransaction(async (tx) => {
      const target = await userRepository.findById(tx, actor.tenantId, userId);
      if (!target || target.status === 'deleted') {
        throw AppError.notFound('User not found.');
      }

      const nextStatus = target.status === 'suspended' ? 'active' : 'suspended';
      const updated = await userRepository.setStatus(tx, actor.tenantId, userId, nextStatus);
      if (!updated) throw AppError.notFound('User not found.');
      if (target.role === 'visitor') {
        await visitorRepository.setStatusByUserId(tx, actor.tenantId, userId, nextStatus);
      }

      if (nextStatus === 'suspended') {
        await bookingRepository.flagAcceptedFutureForUser(tx, actor.tenantId, userId);
      }

      await this.auditService.record(tx, actor, {
        action: nextStatus === 'suspended' ? 'user.suspended' : 'user.reactivated',
        targetType: 'user',
        targetId: target.id,
        targetLabel: target.name,
        oldValue: target.status,
        newValue: nextStatus,
        reason: reason.trim(),
      });

      return toUserDTO(updated);
    });
  }

  async promoteUserToAdmin(actor: Actor, userId: string, reason: string): Promise<UserDTO> {
    if (!reason.trim()) {
      throw AppError.validation('Reason is mandatory for admin role promotion.');
    }

    return this.db.withTransaction(async (tx) => {
      const target = await userRepository.findById(tx, actor.tenantId, userId);
      if (!target || target.status === 'deleted') {
        throw AppError.notFound('User not found.');
      }

      const updated = await userRepository.setRole(tx, actor.tenantId, userId, 'admin');
      if (!updated) throw AppError.notFound('User not found.');

      await this.auditService.record(tx, actor, {
        action: 'user.role_changed',
        targetType: 'user',
        targetId: target.id,
        targetLabel: target.name,
        oldValue: target.role,
        newValue: 'admin',
        reason: reason.trim(),
      });

      return toUserDTO(updated);
    });
  }

  async overrideBooking(actor: Actor, bookingId: string, reason: string): Promise<Booking> {
    if (!reason.trim()) {
      throw AppError.validation('Reason is required for admin booking override.');
    }

    return this.db.withTransaction(async (tx) => {
      const existing = await bookingRepository.findById(tx, actor.tenantId, bookingId, true);
      if (!existing) throw AppError.notFound('Booking not found.');
      if (existing.status === 'cancelled') return existing;
      if (existing.status === 'completed') {
        throw AppError.conflict('Completed bookings cannot be overridden.');
      }

      let updated = await bookingRepository.updateStatus(
        tx,
        actor.tenantId,
        bookingId,
        'cancelled',
        `Admin override: ${reason.trim()}`,
        true
      );
      if (!updated) throw AppError.notFound('Booking not found.');

      if (existing.paymentStatus === 'paid') {
        await paymentRepository.markRefundedByBooking(tx, actor.tenantId, existing.id);
        updated =
          (await bookingRepository.updatePaymentStatus(tx, actor.tenantId, existing.id, 'refunded')) ??
          updated;
      }

      await this.auditService.record(tx, actor, {
        action: 'booking.admin_cancelled',
        targetType: 'booking',
        targetId: existing.id,
        targetLabel: existing.referenceCode,
        oldValue: existing.status,
        newValue: 'cancelled',
        reason: reason.trim(),
      });

      await this.notificationService.pushInApp(tx, actor.tenantId, {
        userId: existing.visitorId,
        title: `Booking cancelled by admin · ${existing.referenceCode}`,
        message: `Reason: ${reason.trim()}`,
        variant: 'warning',
      });

      return updated;
    });
  }

  async exportCsv(actor: Actor, scope: 'listings' | 'bookings'): Promise<string> {
    if (scope === 'listings') {
      const listings = await listingRepository.listForAdmin(this.db, actor, {});
      let csv = 'ID,Title,Area,VehicleType,PricePerHourINR,Capacity,Status,Available,Suspended\n';
      for (const s of listings) {
        csv += `"${s.id}","${s.title.replace(/"/g, '""')}","${s.area}","${s.vehicleType}",${s.pricePerHour},${s.capacity},"${s.status}",${s.available},${s.suspendedByAdmin}\n`;
      }
      await this.auditService.record(this.db, actor, {
        action: 'data.exported',
        targetType: 'system',
        targetId: scope,
        targetLabel: `CSV Export (${scope})`,
        reason: 'Admin exported privacy-scoped CSV report.',
      });
      return csv;
    }

    // Privacy-scoped export: omits personal phone/email/name
    const bookings = await bookingRepository.listForAdmin(this.db, actor, {});
    let csv = 'Reference,ParkingID,DateIST,Start,End,Status,EstimatedINR\n';
    for (const b of bookings) {
      const [y, m, d] = b.date.split('-');
      const dateIst = `${d}/${m}/${y}`;
      csv += `"${b.referenceCode}","${b.parkingId}","${dateIst}","${b.startTime}","${b.endTime}","${b.status}",${b.estimatedAmountInr}\n`;
    }
    await this.auditService.record(this.db, actor, {
      action: 'data.exported',
      targetType: 'system',
      targetId: scope,
      targetLabel: `CSV Export (${scope})`,
      reason: 'Admin exported privacy-scoped CSV report.',
    });
    return csv;
  }

  async verifyDocument(
    actor: Actor,
    docId: string,
    status: 'verified' | 'rejected',
    notes?: string
  ): Promise<ParkingDocument> {
    return this.db.withTransaction(async (tx) => {
      const existing = await ownerProfileRepository.findDocumentById(tx, actor.tenantId, docId);
      if (!existing) throw AppError.notFound('Document not found.');
      const updated = await ownerProfileRepository.verifyDocument(
        tx,
        actor.tenantId,
        docId,
        status,
        actor.id,
        notes
      );
      if (!updated) throw AppError.notFound('Document not found.');

      await this.auditService.record(tx, actor, {
        action: status === 'verified' ? 'listing_document.verified' : 'listing_document.rejected',
        targetType: 'listing',
        targetId: existing.parkingId,
        targetLabel: `${existing.docLabel} (${existing.docType})`,
        oldValue: existing.verificationStatus,
        newValue: status,
        reason: notes,
      });

      return updated;
    });
  }

  async listDocuments(
    actor: Actor,
    status?: DocumentVerificationStatus
  ): Promise<ParkingDocument[]> {
    return ownerProfileRepository.listAllDocuments(this.db, actor.tenantId, status);
  }

  async updateListingCapacity(
    actor: Actor,
    listingId: string,
    capacity: number,
    reason: string
  ): Promise<ParkingSpace> {
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 10000) {
      throw AppError.validation('Capacity must be a whole number between 1 and 10000.');
    }
    if (!reason.trim()) {
      throw AppError.validation('Reason is required to adjust parking capacity.');
    }

    return this.db.withTransaction(async (tx) => {
      const existing = await listingRepository.findById(tx, actor.tenantId, listingId, true);
      if (!existing || existing.status === 'removed') {
        throw AppError.notFound('Listing not found.');
      }

      if (capacity < existing.capacity) {
        const bookings = await bookingRepository.listForAdmin(tx, actor, { status: 'accepted' });
        const activeOnListing = bookings.filter((b) => b.parkingId === existing.id);
        for (const b of activeOnListing) {
          const overlaps = await bookingRepository.countOverlapping(
            tx,
            actor.tenantId,
            existing.id,
            b.date,
            b.startTime,
            b.endTime,
            ['accepted']
          );
          if (overlaps > capacity) {
            throw AppError.conflict(
              `Cannot reduce capacity to ${capacity}: ${overlaps} accepted bookings already overlap on ${b.date}.`
            );
          }
        }
      }

      const updated = await listingRepository.setCapacityByAdmin(tx, actor, listingId, capacity);
      if (!updated) throw AppError.notFound('Listing not found.');

      await this.auditService.record(tx, actor, {
        action: 'listing.capacity_updated',
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: existing.title,
        oldValue: String(existing.capacity),
        newValue: String(capacity),
        reason: reason.trim(),
      });

      await this.notificationService.pushInApp(tx, actor.tenantId, {
        userId: existing.ownerId,
        title: `Listing capacity updated · ${existing.title}`,
        message: `Admin adjusted capacity from ${existing.capacity} to ${capacity}. Reason: ${reason.trim()}`,
        variant: 'info',
      });

      return updated;
    });
  }

  async getPlatformSettings(actor: Actor): Promise<PlatformSettings> {
    return ownerProfileRepository.getPlatformSettings(this.db, actor.tenantId);
  }

  async updatePlatformSettings(
    actor: Actor,
    input: {
      commissionBps: number;
      taxBps: number;
      bookingHoldMinutes: number;
      cancellationFreeHours: number;
    }
  ): Promise<PlatformSettings> {
    if (
      !Number.isInteger(input.commissionBps) ||
      input.commissionBps < 0 ||
      input.commissionBps > 5000
    ) {
      throw AppError.validation('Commission must be between 0 and 5000 bps (0%–50%).');
    }
    if (!Number.isInteger(input.taxBps) || input.taxBps < 0 || input.taxBps > 3000) {
      throw AppError.validation('Tax must be between 0 and 3000 bps (0%–30%).');
    }
    if (
      !Number.isInteger(input.bookingHoldMinutes) ||
      input.bookingHoldMinutes < 5 ||
      input.bookingHoldMinutes > 120
    ) {
      throw AppError.validation('Hold minutes must be between 5 and 120.');
    }
    if (
      !Number.isInteger(input.cancellationFreeHours) ||
      input.cancellationFreeHours < 0 ||
      input.cancellationFreeHours > 72
    ) {
      throw AppError.validation('Free cancellation window must be between 0 and 72 hours.');
    }

    const updated = await ownerProfileRepository.upsertPlatformSettings(
      this.db,
      actor.tenantId,
      input
    );

    await this.auditService.record(this.db, actor, {
      action: 'system.settings_updated',
      targetType: 'system',
      targetId: actor.tenantId,
      targetLabel: 'Platform Settings',
      newValue: `commissionBps=${input.commissionBps}, taxBps=${input.taxBps}, holdMins=${input.bookingHoldMinutes}`,
    });

    return updated;
  }

  async listPayouts(actor: Actor): Promise<OwnerPayout[]> {
    return ownerProfileRepository.listAllPayouts(this.db, actor.tenantId);
  }

  async settleOwnerPayout(
    actor: Actor,
    input: { ownerId: string; amountInr: number; referenceNote: string }
  ): Promise<OwnerPayout> {
    const amountInr = Math.round(Number(input.amountInr));
    if (!input.ownerId || !Number.isFinite(amountInr) || amountInr <= 0) {
      throw AppError.validation('Owner ID and positive payout amount are required.');
    }
    if (!input.referenceNote.trim()) {
      throw AppError.validation('Payout reference note (e.g., UTR / batch ID) is required.');
    }

    const owner = await userRepository.findById(this.db, actor.tenantId, input.ownerId);
    if (!owner || owner.role !== 'owner') {
      throw AppError.notFound('Parking owner account not found.');
    }

    const nowIso = new Date().toISOString();
    const payout: OwnerPayout = {
      id: generateId('payo'),
      tenantId: actor.tenantId,
      ownerId: owner.id,
      amountInr,
      status: 'completed',
      referenceNote: input.referenceNote.trim(),
      createdAt: nowIso,
      settledAt: nowIso,
    };

    await ownerProfileRepository.createPayout(this.db, payout);
    await this.auditService.record(this.db, actor, {
      action: 'payout.settled',
      targetType: 'user',
      targetId: owner.id,
      targetLabel: owner.name,
      newValue: `₹${amountInr} (${payout.referenceNote})`,
    });
    await this.notificationService.pushInApp(this.db, actor.tenantId, {
      userId: owner.id,
      title: `Payout settled · ₹${amountInr}`,
      message: `₹${amountInr} settled to your payout account. Reference: ${payout.referenceNote}.`,
      variant: 'success',
    });

    return payout;
  }
}
