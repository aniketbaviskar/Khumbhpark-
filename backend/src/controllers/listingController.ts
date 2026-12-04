import { Request, Response } from 'express';
import { ListingService } from '../services/listingService.ts';
import { validateListingInput } from '../validators/schemas.ts';

export function createListingController(listingService: ListingService) {
  return {
    listOwned: async (req: Request, res: Response): Promise<void> => {
      const listings = await listingService.listOwned(req.actor);
      res.status(200).json({ success: true, data: { listings } });
    },

    create: async (req: Request, res: Response): Promise<void> => {
      const input = validateListingInput((req.body || {}) as Record<string, unknown>);
      const listing = await listingService.create(req.actor, input);
      res.status(201).json({
        success: true,
        message: 'Listing submitted for admin approval.',
        data: { listing },
      });
    },

    update: async (req: Request, res: Response): Promise<void> => {
      const input = validateListingInput((req.body || {}) as Record<string, unknown>);
      const { space, returnedToPending } = await listingService.updateOwned(
        req.actor,
        String(req.params.id),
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
  };
}
