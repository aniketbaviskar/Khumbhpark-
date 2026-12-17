import { DatabaseClient } from '../config/database.ts';
import {
  Actor,
  DocumentType,
  ListingAvailabilitySchedule,
  ListingFacilities,
  ListingPricingConfig,
  OwnerProfile,
  ParkingDocument,
  ParkingPhoto,
  ParkingSpace,
  VehicleType,
} from '../models/types.ts';
import { bookingRepository } from '../repositories/bookingRepository.ts';
import { listingRepository } from '../repositories/listingRepository.ts';
import { ownerProfileRepository } from '../repositories/ownerProfileRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { getTodayIST, toMinutes } from '../utils/time.ts';
import { AuditService } from './auditService.ts';
import { MediaService } from './mediaService.ts';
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
  ownerName?: string;
  contactPhone?: string;
  state?: string;
  district?: string;
  city?: string;
  fullAddress?: string;
  pinCode?: string;
  propertyType?: ParkingSpace['propertyType'];
  carCapacity?: number;
  bikeCapacity?: number;
  suvCapacity?: number;
  otherCategories?: string[];
  minHours?: number;
  maxHours?: number;
  pricingConfig?: ListingPricingConfig;
  facilities?: ListingFacilities;
  availabilitySchedule?: ListingAvailabilitySchedule;
  saveAsDraft?: boolean;
}

export class ListingService {
  private readonly db: DatabaseClient;
  private readonly auditService: AuditService;
  private readonly notificationService: NotificationService;
  private readonly mediaService?: MediaService;

  constructor(
    db: DatabaseClient,
    auditService: AuditService,
    notificationService: NotificationService,
    mediaService?: MediaService
  ) {
    this.db = db;
    this.auditService = auditService;
    this.notificationService = notificationService;
    this.mediaService = mediaService;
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
      workflowStage: input.saveAsDraft ? 'draft' : 'pending_verification',
      verificationTier: 'pending',
      available: !input.saveAsDraft,
      suspendedByAdmin: false,
      approxCoords: input.approxCoords,
      photos: input.photos,
      ownerName: input.ownerName ?? actor.name,
      contactPhone: input.contactPhone,
      state: input.state ?? 'Maharashtra',
      district: input.district ?? 'Nashik',
      city: input.city ?? 'Nashik',
      fullAddress: input.fullAddress,
      pinCode: input.pinCode,
      propertyType: input.propertyType ?? 'residential',
      carCapacity: input.carCapacity ?? 0,
      bikeCapacity: input.bikeCapacity ?? 0,
      suvCapacity: input.suvCapacity ?? 0,
      otherCategories: input.otherCategories,
      minHours: input.minHours ?? 1,
      maxHours: input.maxHours ?? 24,
      pricingConfig: input.pricingConfig,
      facilities: input.facilities,
      availabilitySchedule: input.availabilitySchedule,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const created = await this.db.withTransaction(async (tx) => {
      const saved = await listingRepository.create(tx, actor, newSpace);
      if (this.mediaService) {
        await this.mediaService.verifyAndAttachListingPhotos(tx, actor, saved.id, input.photos);
      }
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
        workflowStage:
          nextStatus === 'pending'
            ? input.saveAsDraft
              ? 'draft'
              : 'pending_verification'
            : existing.workflowStage,
        ownerName: input.ownerName ?? existing.ownerName,
        contactPhone: input.contactPhone ?? existing.contactPhone,
        state: input.state ?? existing.state,
        district: input.district ?? existing.district,
        city: input.city ?? existing.city,
        fullAddress: input.fullAddress ?? existing.fullAddress,
        pinCode: input.pinCode ?? existing.pinCode,
        propertyType: input.propertyType ?? existing.propertyType,
        carCapacity: input.carCapacity ?? existing.carCapacity,
        bikeCapacity: input.bikeCapacity ?? existing.bikeCapacity,
        suvCapacity: input.suvCapacity ?? existing.suvCapacity,
        otherCategories: input.otherCategories ?? existing.otherCategories,
        minHours: input.minHours ?? existing.minHours,
        maxHours: input.maxHours ?? existing.maxHours,
        pricingConfig: input.pricingConfig ?? existing.pricingConfig,
        facilities: input.facilities ?? existing.facilities,
        availabilitySchedule: input.availabilitySchedule ?? existing.availabilitySchedule,
        rejectionReason: nextStatus === 'pending' ? undefined : existing.rejectionReason,
        updatedAt: new Date().toISOString(),
      });
      if (this.mediaService && updated) {
        await this.mediaService.verifyAndAttachListingPhotos(tx, actor, updated.id, input.photos);
        const previousIds = (existing.photos || [])
          .map((p) => p.publicId)
          .filter((id): id is string => Boolean(id));
        const retainedIds = new Set(
          (input.photos || []).map((p) => p.publicId).filter((id): id is string => Boolean(id))
        );
        const removedIds = previousIds.filter((id) => !retainedIds.has(id));
        await this.mediaService.markListingPhotosOrphaned(tx, actor, updated.id, removedIds);
      }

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
      if (this.mediaService) {
        const photoIds = (existing.photos || [])
          .map((p) => p.publicId)
          .filter((id): id is string => Boolean(id));
        await this.mediaService.markListingPhotosOrphaned(tx, actor, existing.id, photoIds);
      }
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

  async getOwnerProfile(actor: Actor): Promise<OwnerProfile | null> {
    return ownerProfileRepository.findByUserId(this.db, actor.tenantId, actor.id);
  }

  async upsertOwnerProfile(
    actor: Actor,
    input: {
      propertyType: OwnerProfile['propertyType'];
      payoutUpi?: string;
      payoutAccountNote?: string;
      bankAccountNumber?: string;
    }
  ): Promise<OwnerProfile> {
    const nowIso = new Date().toISOString();
    const cleanedAcct = input.bankAccountNumber?.replace(/\s+/g, '');
    const bankAccountLast4 =
      cleanedAcct && cleanedAcct.length >= 4 ? cleanedAcct.slice(-4) : undefined;
    const profile = await ownerProfileRepository.upsert(this.db, {
      userId: actor.id,
      tenantId: actor.tenantId,
      propertyType: input.propertyType,
      kycStatus: 'pending',
      payoutUpi: input.payoutUpi,
      payoutAccountNote: input.payoutAccountNote,
      bankAccountLast4,
      nowIso,
    });
    await this.auditService.record(this.db, actor, {
      action: 'owner_profile.updated',
      targetType: 'user',
      targetId: actor.id,
      targetLabel: actor.name,
      newValue: input.propertyType,
    });
    return profile;
  }

  async updateScheduleOwned(
    actor: Actor,
    listingId: string,
    schedule: ListingAvailabilitySchedule,
    capacity?: number
  ): Promise<ParkingSpace> {
    if (toMinutes(schedule.openTime) >= toMinutes(schedule.closeTime)) {
      throw AppError.validation('Closing time must be after opening time.');
    }
    if (capacity !== undefined && (!Number.isInteger(capacity) || capacity < 1)) {
      throw AppError.validation('Capacity must be a positive whole number.');
    }

    return this.db.withTransaction(async (tx) => {
      const existing = await listingRepository.findById(tx, actor.tenantId, listingId, true);
      if (!existing || existing.status === 'removed') {
        throw AppError.notFound('Listing not found.');
      }
      if (existing.ownerId !== actor.id) {
        throw AppError.forbidden('Forbidden: you do not own this listing.');
      }

      const ownerBookings = await bookingRepository.listForOwner(tx, actor);
      const activeForListing = ownerBookings.filter(
        (b) => b.parkingId === listingId && b.status === 'accepted'
      );

      for (const blocked of schedule.blockedDates || []) {
        if (activeForListing.some((b) => b.date === blocked)) {
          throw AppError.conflict(
            `Cannot block ${blocked} because confirmed reservations exist on that date.`
          );
        }
      }

      if (capacity !== undefined && capacity < existing.capacity && activeForListing.length > 0) {
        const byDate = new Map<string, number>();
        for (const b of activeForListing) {
          byDate.set(b.date, (byDate.get(b.date) || 0) + 1);
        }
        const maxConfirmed = Math.max(...Array.from(byDate.values()));
        if (capacity < maxConfirmed) {
          throw AppError.conflict(
            `Cannot reduce capacity below ${maxConfirmed} due to existing confirmed bookings.`
          );
        }
      }

      const updated = await listingRepository.updateScheduleOwned(
        tx,
        actor,
        listingId,
        schedule,
        capacity
      );
      if (!updated) throw AppError.notFound('Listing not found.');

      await this.auditService.record(tx, actor, {
        action: 'listing.schedule_updated',
        targetType: 'listing',
        targetId: listingId,
        targetLabel: existing.title,
        newValue: `capacity=${updated.capacity}, blocked=${schedule.blockedDates.length}`,
      });
      return updated;
    });
  }

  async getOwnerDashboard(actor: Actor) {
    const [listings, bookings, payouts, commissionBps] = await Promise.all([
      listingRepository.listByOwner(this.db, actor),
      bookingRepository.listForOwner(this.db, actor),
      ownerProfileRepository.listPayoutsByOwner(this.db, actor.tenantId, actor.id),
      ownerProfileRepository.getCommissionBps(this.db, actor.tenantId),
    ]);

    const todayIst = getTodayIST();
    const monthPrefix = todayIst.slice(0, 7);

    const activeListings = listings.filter(
      (s) => s.status === 'approved' && s.available && !s.suspendedByAdmin
    );
    const pendingVerification = listings.filter((s) => s.status === 'pending').length;
    const availableCapacity = activeListings.reduce((sum, s) => sum + s.capacity, 0);

    const todaysBookings = bookings.filter(
      (b) => b.date === todayIst && (b.status === 'accepted' || b.status === 'completed')
    ).length;
    const monthlyBookings = bookings.filter(
      (b) => b.date.startsWith(monthPrefix) && (b.status === 'accepted' || b.status === 'completed')
    ).length;

    const settledBookings = bookings.filter(
      (b) => b.status === 'completed' || (b.status === 'accepted' && b.paymentStatus === 'paid')
    );

    const transactions = settledBookings.map((b) => {
      const gross = b.estimatedAmountInr;
      const commission =
        b.commissionInr && b.commissionInr > 0
          ? b.commissionInr
          : Math.round((gross * commissionBps) / 10000);
      const net = b.netOwnerInr && b.netOwnerInr > 0 ? b.netOwnerInr : Math.max(0, gross - commission);
      return {
        bookingId: b.id,
        referenceCode: b.referenceCode,
        listingTitle: b.listingTitle,
        date: b.date,
        grossInr: gross,
        commissionInr: commission,
        netInr: net,
        status: b.status,
        paymentStatus: b.paymentStatus ?? 'pending',
      };
    });

    const grossEarningsInr = transactions.reduce((s, t) => s + t.grossInr, 0);
    const platformCommissionInr = transactions.reduce((s, t) => s + t.commissionInr, 0);
    const applicableDeductionsInr = 0;
    const netEarningsInr = transactions.reduce((s, t) => s + t.netInr, 0);

    const completedPayoutsInr = payouts
      .filter((p) => p.status === 'completed')
      .reduce((s, p) => s + p.amountInr, 0);
    const pendingPayoutsInr = Math.max(0, netEarningsInr - completedPayoutsInr);

    return {
      kpis: {
        totalProperties: listings.length,
        activeListings: activeListings.length,
        pendingVerification,
        todaysBookings,
        monthlyBookings,
        totalEarningsInr: netEarningsInr,
        availableCapacity,
      },
      financials: {
        commissionBps,
        grossEarningsInr,
        platformCommissionInr,
        applicableDeductionsInr,
        netEarningsInr,
        pendingPayoutsInr,
        completedPayoutsInr,
      },
      transactions,
      payouts,
    };
  }

  async listListingDocuments(actor: Actor, listingId: string): Promise<ParkingDocument[]> {
    const existing = await listingRepository.findById(this.db, actor.tenantId, listingId);
    if (!existing || existing.status === 'removed') {
      throw AppError.notFound('Listing not found.');
    }
    if (existing.ownerId !== actor.id) {
      throw AppError.forbidden('Forbidden: you do not own this listing.');
    }
    return ownerProfileRepository.listDocumentsByListing(this.db, actor.tenantId, listingId);
  }

  async submitListingDocument(
    actor: Actor,
    listingId: string,
    input: { docType: DocumentType; docLabel: string; fileRef: string }
  ): Promise<ParkingDocument> {
    return this.db.withTransaction(async (tx) => {
      const existing = await listingRepository.findById(tx, actor.tenantId, listingId);
      if (!existing || existing.status === 'removed') {
        throw AppError.notFound('Listing not found.');
      }
      if (existing.ownerId !== actor.id) {
        throw AppError.forbidden('Forbidden: you do not own this listing.');
      }

      const doc: ParkingDocument = {
        id: generateId('doc'),
        tenantId: actor.tenantId,
        parkingId: listingId,
        ownerId: actor.id,
        docType: input.docType,
        docLabel: input.docLabel.trim(),
        fileRef: input.fileRef.trim(),
        verificationStatus: 'pending',
        createdAt: new Date().toISOString(),
      };
      await ownerProfileRepository.createDocument(tx, doc);
      await this.auditService.record(tx, actor, {
        action: 'listing_document.submitted',
        targetType: 'listing',
        targetId: listingId,
        targetLabel: `${existing.title} · ${doc.docType}`,
        newValue: doc.id,
      });
      return doc;
    });
  }
}
