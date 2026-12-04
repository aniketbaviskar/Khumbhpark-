import { DatabaseClient } from '../config/database.ts';
import { MAX_SEARCH_PAGE_SIZE } from '../constants/index.ts';
import { ManagedArea, PublicParkingProjection } from '../models/types.ts';
import { bookingRepository } from '../repositories/bookingRepository.ts';
import { listingRepository } from '../repositories/listingRepository.ts';
import { AppError } from '../utils/appError.ts';
import { computeHoursBetween, toMinutes } from '../utils/time.ts';

export interface SearchQuery {
  area?: string;
  vehicle?: 'all' | 'car' | 'bike';
  maxPrice?: string;
  sort?: 'price' | 'newest';
  date?: string;
  startTime?: string;
  endTime?: string;
  hideUnavailable?: boolean;
  page?: number;
  limit?: number;
}

export class SearchService {
  private readonly db: DatabaseClient;

  constructor(db: DatabaseClient) {
    this.db = db;
  }

  async listAreas(tenantId: string): Promise<ManagedArea[]> {
    return listingRepository.listActiveAreas(this.db, tenantId);
  }

  async checkSlotAvailability(
    tenantId: string,
    parkingId: string,
    date?: string,
    startTime?: string,
    endTime?: string
  ): Promise<{ available: boolean; remainingCapacity: number; reason?: string }> {
    const space = await listingRepository.findPublicById(this.db, tenantId, parkingId);
    if (!space) {
      return { available: false, remainingCapacity: 0, reason: 'Listing is unavailable.' };
    }
    if (!date || !startTime || !endTime) {
      return { available: true, remainingCapacity: space.capacity };
    }

    const reqStart = toMinutes(startTime);
    const reqEnd = toMinutes(endTime);
    if (Number.isNaN(reqStart) || Number.isNaN(reqEnd) || computeHoursBetween(startTime, endTime) <= 0) {
      return { available: false, remainingCapacity: 0, reason: 'End time must be after start time.' };
    }

    const overlappingCount = await bookingRepository.countOverlapping(
      this.db,
      tenantId,
      parkingId,
      date,
      startTime,
      endTime,
      ['pending', 'accepted']
    );

    const remainingCapacity = Math.max(0, space.capacity - overlappingCount);
    return {
      available: overlappingCount < space.capacity,
      remainingCapacity,
      reason:
        overlappingCount >= space.capacity
          ? `All ${space.capacity} slot(s) are already booked or held during this window. Try an adjacent time slot.`
          : undefined,
    };
  }

  async searchPublicListings(
    tenantId: string,
    filters: SearchQuery
  ): Promise<{
    results: Array<PublicParkingProjection & { windowAvailable: boolean }>;
    total: number;
    page: number;
    totalPages: number;
    priceWarning: string | null;
  }> {
    const areaQuery = (filters.area || '').trim().toLowerCase();
    const vehicle = filters.vehicle || 'all';
    let maxPrice: number | null = null;
    let priceWarning: string | null = null;

    if (filters.maxPrice !== undefined && filters.maxPrice.trim() !== '') {
      const parsed = Number(filters.maxPrice.trim());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        priceWarning = 'Invalid max price ignored. Showing all prices.';
      } else {
        maxPrice = parsed;
      }
    }

    const publicSpaces = await listingRepository.listPublic(this.db, tenantId);
    const filtered = publicSpaces.filter((item) => {
      const matchArea =
        !areaQuery ||
        item.area.toLowerCase().includes(areaQuery) ||
        item.title.toLowerCase().includes(areaQuery) ||
        item.landmarkNote.toLowerCase().includes(areaQuery);

      const matchVehicle =
        vehicle === 'all' || item.vehicleType === 'both' || item.vehicleType === vehicle;

      const matchPrice = maxPrice === null || item.pricePerHour <= maxPrice;

      return matchArea && matchVehicle && matchPrice;
    });

    const withAvailability: Array<PublicParkingProjection & { windowAvailable: boolean }> = [];
    for (const item of filtered) {
      let windowAvailable = true;
      if (filters.date && filters.startTime && filters.endTime) {
        const check = await this.checkSlotAvailability(
          tenantId,
          item.id,
          filters.date,
          filters.startTime,
          filters.endTime
        );
        windowAvailable = check.available;
      }
      if (!filters.hideUnavailable || windowAvailable) {
        withAvailability.push({ ...item, windowAvailable });
      }
    }

    const sortBy = filters.sort === 'newest' ? 'newest' : 'price';
    withAvailability.sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return a.pricePerHour - b.pricePerHour;
    });

    const limit = Math.min(MAX_SEARCH_PAGE_SIZE, Math.max(1, Number(filters.limit) || MAX_SEARCH_PAGE_SIZE));
    const total = withAvailability.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(totalPages, Math.max(1, Number(filters.page) || 1));
    const paginated = withAvailability.slice((page - 1) * limit, page * limit);

    return { results: paginated, total, page, totalPages, priceWarning };
  }

  async getPublicListingById(tenantId: string, id: string): Promise<PublicParkingProjection> {
    const space = await listingRepository.findPublicById(this.db, tenantId, id);
    if (!space) {
      throw AppError.notFound('Listing not found.');
    }
    return space;
  }
}
