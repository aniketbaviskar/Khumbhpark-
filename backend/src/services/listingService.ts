import { DatabaseClient } from '../config/database.ts';
import { Actor, ParkingPhoto, ParkingSpace, VehicleType } from '../models/types.ts';
import { bookingRepository } from '../repositories/bookingRepository.ts';
import { listingRepository } from '../repositories/listingRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { AuditService } from './auditService.ts';
import { NotificationService } from './notificationService.ts';

export interface ListingInput {
  title: string;
  area: string;
  landmarkNote: string;
  description: string;
  vehicleType: VehicleType;
  pricePerHour: number;
  capacity: number;
  approxCoords?: { lat: number; lng: number };
  photos?: ParkingPhoto[];
}

export class ListingService {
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

  async listOwned(actor: Actor): Promise<ParkingSpace[]> {
    return listingRepository.listByOwner(this.db, actor);
  }

  async create(actor: Actor, input: ListingInput): Promise<ParkingSpace> {
    const nowIso = new Date().toISOString();
    const newSpace: ParkingSpace = {
      id: generateId('space'),
      tenantId: actor.tenantId,
      ownerId: actor.id,
      title: input.title,
      area: input.area,
      landmarkNote: input.landmarkNote,
      description: input.description,
      vehicleType: input.vehicleType,
      pricePerHour: input.pricePerHour,
      capacity: input.capacity,
      status: 'pending',
      available: true,
      suspendedByAdmin: false,
      approxCoords: input.approxCoords,
      photos: input.photos,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const created = await this.db.withTransaction(async (tx) => {
      const saved = await listingRepository.create(tx, actor, newSpace);
      await this.auditService.record(tx, actor, {
        action: 'listing.submitted',
        targetType: 'listing',
        targetId: saved.id,
        targetLabel: saved.title,
        newValue: 'pending',
      });
      return saved;
    });

    this.notificationService.enqueueEmail({
      eventType: 'ListingSubmitted',
      recipientUserId: actor.id,
      subject: `Listing submitted · ${created.title}`,
      summary: 'Your listing is pending admin moderation.',
      requestId: actor.requestId,
    });

    return created;
  }

  async updateOwned(
    actor: Actor,
    listingId: string,
    input: ListingInput
  ): Promise<{ space: ParkingSpace; returnedToPending: boolean }> {
    return this.db.withTransaction(async (tx) => {
      const existing = await listingRepository.findById(tx, actor.tenantId, listingId, true);
      if (!existing || existing.status === 'removed') {
        throw AppError.notFound('Listing not found.');
      }
      if (existing.ownerId !== actor.id) {
        throw AppError.forbidden('Forbidden: you do not own this listing.');
      }

      // FR-LIST-03: Material change (price, area, capacity) on approved listing returns to pending
      const materialChange =
        existing.pricePerHour !== input.pricePerHour ||
        existing.area !== input.area ||
        existing.capacity !== input.capacity;

      const nextStatus =
        existing.status === 'rejected'
          ? 'pending'
          : existing.status === 'approved' && materialChange
          ? 'pending'
          : existing.status;

      const updated = await listingRepository.updateOwned(tx, actor, {
        ...existing,
        title: input.title,
        area: input.area,
        landmarkNote: input.landmarkNote,
        description: input.description,
        vehicleType: input.vehicleType,
        pricePerHour: input.pricePerHour,
        capacity: input.capacity,
        approxCoords: input.approxCoords,
        photos: input.photos,
        status: nextStatus,
        rejectionReason: nextStatus === 'pending' ? undefined : existing.rejectionReason,
        updatedAt: new Date().toISOString(),
      });

      if (!updated) {
        throw AppError.notFound('Listing not found.');
      }

      await this.auditService.record(tx, actor, {
        action: 'listing.edited',
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: updated.title,
        oldValue: existing.status,
        newValue: nextStatus,
        reason: materialChange ? 'Material edit returned listing to pending review.' : undefined,
      });

      return { space: updated, returnedToPending: nextStatus === 'pending' };
    });
  }

  async toggleAvailability(actor: Actor, listingId: string): Promise<ParkingSpace> {
    return this.db.withTransaction(async (tx) => {
      const existing = await listingRepository.findById(tx, actor.tenantId, listingId, true);
      if (!existing || existing.status === 'removed') {
        throw AppError.notFound('Listing not found.');
      }
      if (existing.ownerId !== actor.id) {
        throw AppError.forbidden('Forbidden: you do not own this listing.');
      }

      const nextAvail = !existing.available;
      const updated = await listingRepository.setAvailabilityOwned(tx, actor, listingId, nextAvail);
      if (!updated) {
        throw AppError.notFound('Listing not found.');
      }

      await this.auditService.record(tx, actor, {
        action: nextAvail ? 'listing.resumed' : 'listing.paused',
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: existing.title,
        oldValue: String(existing.available),
        newValue: String(nextAvail),
      });

      return updated;
    });
  }

  async deleteOwned(actor: Actor, listingId: string): Promise<void> {
    await this.db.withTransaction(async (tx) => {
      const existing = await listingRepository.findById(tx, actor.tenantId, listingId, true);
      if (!existing || existing.status === 'removed') {
        throw AppError.notFound('Listing not found.');
      }
      if (existing.ownerId !== actor.id) {
        throw AppError.forbidden('Forbidden: you do not own this listing.');
      }

      const hasActive = await bookingRepository.hasActiveFutureAcceptedForListing(
        tx,
        actor.tenantId,
        listingId
      );
      if (hasActive) {
        throw AppError.conflict(
          'Deletion blocked: this listing has active accepted future bookings. Pause it instead.'
        );
      }

      await listingRepository.softRemoveOwned(tx, actor, listingId);
      await this.auditService.record(tx, actor, {
        action: 'listing.removed',
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: existing.title,
        oldValue: existing.status,
        newValue: 'removed',
      });
    });
  }
}
