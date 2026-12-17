import { Request, Response } from 'express';
import { EnvConfig } from '../config/env.ts';
import { DocumentType, ListingAvailabilitySchedule, OwnerProfile } from '../models/types.ts';
import { ListingService } from '../services/listingService.ts';
import { MediaService } from '../services/mediaService.ts';
import { AppError } from '../utils/appError.ts';
import { validateListingInput } from '../validators/schemas.ts';

export function createListingController(
  listingService: ListingService,
  mediaService?: MediaService,
  cfg?: EnvConfig
) {
  return {
    listOwned: async (req: Request, res: Response): Promise<void> => {
      const listings = await listingService.listOwned(req.actor);
      res.status(200).json({ success: true, data: { listings } });
    },

    create: async (req: Request, res: Response): Promise<void> => {
      const input = validateListingInput((req.body || {}) as Record<string, unknown>, {
        expectedCloudName: cfg?.cloudinaryCloudName,
        expectedTenantId: req.actor.tenantId,
        expectedOwnerId: req.actor.id,
      });
      const listing = await listingService.create(req.actor, input);
      res.status(201).json({
        success: true,
        message: 'Listing submitted for admin approval.',
        data: { listing },
      });
    },

    update: async (req: Request, res: Response): Promise<void> => {
      const listingId = String(req.params.id);
      const input = validateListingInput((req.body || {}) as Record<string, unknown>, {
        expectedCloudName: cfg?.cloudinaryCloudName,
        expectedTenantId: req.actor.tenantId,
        expectedOwnerId: req.actor.id,
        listingId,
      });
      const { space, returnedToPending } = await listingService.updateOwned(
        req.actor,
        listingId,
        input
      );
      res.status(200).json({
        success: true,
        message: returnedToPending
          ? 'Listing updated and sent to admin review before going public.'
          : 'Listing updated.',
        data: { listing: space },
      });
    },

    toggleAvailability: async (req: Request, res: Response): Promise<void> => {
      const listing = await listingService.toggleAvailability(
        req.actor,
        String(req.params.id)
      );
      res.status(200).json({
        success: true,
        message: listing.available
          ? 'Listing resumed in public search.'
          : 'Listing paused. Existing accepted bookings stay active.',
        data: { listing },
      });
    },

    remove: async (req: Request, res: Response): Promise<void> => {
      await listingService.deleteOwned(req.actor, String(req.params.id));
      res.status(200).json({
        success: true,
        message: 'Listing removed.',
      });
    },

    getOwnerProfile: async (req: Request, res: Response): Promise<void> => {
      const profile = await listingService.getOwnerProfile(req.actor);
      res.status(200).json({ success: true, data: { profile } });
    },

    upsertOwnerProfile: async (req: Request, res: Response): Promise<void> => {
      const propertyType = req.body?.propertyType as OwnerProfile['propertyType'];
      if (!['residential', 'commercial', 'society', 'open_plot'].includes(propertyType)) {
        throw AppError.validation('Property type must be residential, commercial, society, or open_plot.');
      }
      const payoutUpi = typeof req.body?.payoutUpi === 'string' ? req.body.payoutUpi.trim() : undefined;
      const payoutAccountNote =
        typeof req.body?.payoutAccountNote === 'string' ? req.body.payoutAccountNote.trim() : undefined;
      const bankAccountNumber =
        typeof req.body?.bankAccountNumber === 'string' ? req.body.bankAccountNumber.trim() : undefined;
      const profile = await listingService.upsertOwnerProfile(req.actor, {
        propertyType,
        payoutUpi,
        payoutAccountNote,
        bankAccountNumber,
      });
      res.status(200).json({ success: true, message: 'Owner profile saved.', data: { profile } });
    },

    getDashboard: async (req: Request, res: Response): Promise<void> => {
      const dashboard = await listingService.getOwnerDashboard(req.actor);
      res.status(200).json({ success: true, data: dashboard });
    },

    updateSchedule: async (req: Request, res: Response): Promise<void> => {
      const schedule = req.body?.availabilitySchedule as ListingAvailabilitySchedule | undefined;
      if (
        !schedule ||
        typeof schedule.openTime !== 'string' ||
        typeof schedule.closeTime !== 'string' ||
        !Array.isArray(schedule.weeklyDays) ||
        !Array.isArray(schedule.blockedDates)
      ) {
        throw AppError.validation('Valid operating hours, weeklyDays, and blockedDates are required.');
      }
      const capacity =
        req.body?.capacity !== undefined ? Number(req.body.capacity) : undefined;
      const listing = await listingService.updateScheduleOwned(
        req.actor,
        String(req.params.id),
        schedule,
        capacity
      );
      res.status(200).json({
        success: true,
        message: 'Availability schedule updated.',
        data: { listing },
      });
    },

    listDocuments: async (req: Request, res: Response): Promise<void> => {
      const documents = await listingService.listListingDocuments(req.actor, String(req.params.id));
      res.status(200).json({ success: true, data: { documents } });
    },

    submitDocument: async (req: Request, res: Response): Promise<void> => {
      const docType = req.body?.docType as DocumentType;
      const docLabel = typeof req.body?.docLabel === 'string' ? req.body.docLabel.trim() : '';
      const fileRef = typeof req.body?.fileRef === 'string' ? req.body.fileRef.trim() : '';
      if (!['ownership', 'authority_approval', 'identity'].includes(docType)) {
        throw AppError.validation('Document type must be ownership, authority_approval, or identity.');
      }
      if (!docLabel || docLabel.length > 150 || !fileRef || fileRef.length > 512) {
        throw AppError.validation('Valid document label and file reference are required.');
      }
      const document = await listingService.submitListingDocument(req.actor, String(req.params.id), {
        docType,
        docLabel,
        fileRef,
      });
      res.status(201).json({
        success: true,
        message: 'Verification document submitted.',
        data: { document },
      });
    },

    requestPhotoUploadSignature: async (req: Request, res: Response): Promise<void> => {
      if (!mediaService) {
        throw new AppError(503, 'Media service is unavailable.', 'MEDIA_STORAGE_UNCONFIGURED');
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const authorization = await mediaService.createPhotoUploadAuthorization(req.actor, {
        listingId: typeof body.listingId === 'string' ? body.listingId : undefined,
        fileName: typeof body.fileName === 'string' ? body.fileName : '',
        mimeType: typeof body.mimeType === 'string' ? body.mimeType : '',
        sizeBytes: Number(body.sizeBytes),
        fileHeaderHex: typeof body.fileHeaderHex === 'string' ? body.fileHeaderHex : '',
        existingPhotoCount:
          body.existingPhotoCount !== undefined ? Number(body.existingPhotoCount) : undefined,
      });
      res.status(200).json({
        success: true,
        data: authorization,
      });
    },
  };
}
