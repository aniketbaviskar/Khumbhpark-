import { Request, Response } from 'express';
import { SearchService } from '../services/searchService.ts';

export function createSearchController(searchService: SearchService) {
  return {
    listAreas: async (req: Request, res: Response): Promise<void> => {
      const areas = await searchService.listAreas(req.tenantId);
      res.status(200).json({ success: true, data: { areas } });
    },

    searchListings: async (req: Request, res: Response): Promise<void> => {
      const vehicleParam = req.query.vehicle;
      const vehicle =
        vehicleParam === 'car' || vehicleParam === 'bike' ? vehicleParam : 'all';
      const sort = req.query.sort === 'newest' ? 'newest' : 'price';

      const result = await searchService.searchPublicListings(req.tenantId, {
        area: typeof req.query.area === 'string' ? req.query.area : undefined,
        vehicle,
        maxPrice: typeof req.query.maxPrice === 'string' ? req.query.maxPrice : undefined,
        sort,
        date: typeof req.query.date === 'string' ? req.query.date : undefined,
        startTime: typeof req.query.startTime === 'string' ? req.query.startTime : undefined,
        endTime: typeof req.query.endTime === 'string' ? req.query.endTime : undefined,
        hideUnavailable: req.query.hideUnavailable === 'true',
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 20,
      });

      res.status(200).json({ success: true, data: result });
    },

    getListingById: async (req: Request, res: Response): Promise<void> => {
      const listing = await searchService.getPublicListingById(
        req.tenantId,
        String(req.params.id)
      );
      res.status(200).json({ success: true, data: { listing } });
    },

    checkAvailability: async (req: Request, res: Response): Promise<void> => {
      const availability = await searchService.checkSlotAvailability(
        req.tenantId,
        String(req.params.id),
        typeof req.query.date === 'string' ? req.query.date : undefined,
        typeof req.query.startTime === 'string' ? req.query.startTime : undefined,
        typeof req.query.endTime === 'string' ? req.query.endTime : undefined
      );
      res.status(200).json({ success: true, data: availability });
    },
  };
}
