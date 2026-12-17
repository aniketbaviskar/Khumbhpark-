import { Request, Response } from 'express';
import { SearchService, SearchSortOption, SearchVehicleFilter } from '../services/searchService.ts';
import { VehicleCategory } from '../models/types.ts';

const VALID_VEHICLES = new Set(['all', 'car', 'bike', 'two_wheeler', 'suv', 'tempo', 'bus']);
const VALID_SORTS = new Set(['price', 'price_asc', 'price_desc', 'distance', 'availability', 'newest']);

export function createSearchController(searchService: SearchService) {
  return {
    listAreas: async (req: Request, res: Response): Promise<void> => {
      const areas = await searchService.listAreas(req.tenantId);
      res.status(200).json({ success: true, data: { areas } });
    },

    searchListings: async (req: Request, res: Response): Promise<void> => {
      const vehicleParam = typeof req.query.vehicle === 'string' ? req.query.vehicle : 'all';
      const vehicle: SearchVehicleFilter = VALID_VEHICLES.has(vehicleParam)
        ? (vehicleParam as SearchVehicleFilter)
        : 'all';

      const sortParam = typeof req.query.sort === 'string' ? req.query.sort : 'price';
      const sort: SearchSortOption = VALID_SORTS.has(sortParam)
        ? (sortParam as SearchSortOption)
        : 'price';

      const facilitiesRaw =
        typeof req.query.facilities === 'string' ? req.query.facilities : '';
      const facilities = facilitiesRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const result = await searchService.searchPublicListings(req.tenantId, {
        area: typeof req.query.area === 'string' ? req.query.area : undefined,
        destination:
          typeof req.query.destination === 'string' ? req.query.destination : undefined,
        vehicle,
        minPrice: typeof req.query.minPrice === 'string' ? req.query.minPrice : undefined,
        maxPrice: typeof req.query.maxPrice === 'string' ? req.query.maxPrice : undefined,
        facilities,
        verifiedOnly: req.query.verifiedOnly === 'true',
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
      const vcParam = typeof req.query.vehicleCategory === 'string' ? req.query.vehicleCategory : 'car';
      const vehicleCategory: VehicleCategory =
        vcParam === 'two_wheeler' || vcParam === 'suv' || vcParam === 'tempo' || vcParam === 'bus'
          ? vcParam
          : 'car';

      const availability = await searchService.checkSlotAvailability(
        req.tenantId,
        String(req.params.id),
        typeof req.query.date === 'string' ? req.query.date : undefined,
        typeof req.query.startTime === 'string' ? req.query.startTime : undefined,
        typeof req.query.endTime === 'string' ? req.query.endTime : undefined,
        vehicleCategory
      );
      res.status(200).json({ success: true, data: availability });
    },
  };
}
