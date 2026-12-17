import { DatabaseClient } from '../config/database.ts';
import { MAX_SEARCH_PAGE_SIZE } from '../constants/index.ts';
import {
  ManagedArea,
  PublicParkingProjection,
  VehicleCategory,
} from '../models/types.ts';
import { bookingRepository } from '../repositories/bookingRepository.ts';
import { listingRepository } from '../repositories/listingRepository.ts';
import { reviewRepository } from '../repositories/reviewRepository.ts';
import { AppError } from '../utils/appError.ts';
import { computeHoursBetween, toMinutes } from '../utils/time.ts';
import {
  DESTINATION_COORDS,
  haversineDistanceKm,
  supportsVehicleCategory,
  validateScheduleAndCapacity,
} from './pricingEngine.ts';

export type SearchVehicleFilter = 'all' | 'car' | 'bike' | VehicleCategory;
export type SearchSortOption = 'price' | 'price_asc' | 'price_desc' | 'distance' | 'availability' | 'newest';

export interface SearchQuery {
  area?: string;
  destination?: string;
  vehicle?: SearchVehicleFilter;
  minPrice?: string;
  maxPrice?: string;
  facilities?: string[];
  verifiedOnly?: boolean;
  sort?: SearchSortOption;
  date?: string;
  startTime?: string;
  endTime?: string;
  hideUnavailable?: boolean;
  page?: number;
  limit?: number;
}

function normalizeCategoryFilter(v?: SearchVehicleFilter): VehicleCategory | null {
  if (!v || v === 'all') return null;
  if (v === 'bike') return 'two_wheeler';
  return v;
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
    endTime?: string,
    vehicleCategory: VehicleCategory = 'car'
  ): Promise<{ available: boolean; remainingCapacity: number; reason?: string }> {
    const space = await listingRepository.findById(this.db, tenantId, parkingId);
    if (!space || space.status !== 'approved' || !space.available || space.suspendedByAdmin) {
      return { available: false, remainingCapacity: 0, reason: 'Listing is unavailable.' };
    }
    if (!date || !startTime || !endTime) {
      return { available: true, remainingCapacity: space.capacity };
    }

    const reqStart = toMinutes(startTime);
    const reqEnd = toMinutes(endTime);
    if (
      Number.isNaN(reqStart) ||
      Number.isNaN(reqEnd) ||
      computeHoursBetween(startTime, endTime) <= 0
    ) {
      return {
        available: false,
        remainingCapacity: 0,
        reason: 'Departure time must be after arrival time.',
      };
    }

    const scheduleCheck = validateScheduleAndCapacity(
      space,
      date,
      startTime,
      endTime,
      vehicleCategory
    );
    if (scheduleCheck.reason || scheduleCheck.effectiveCapacity <= 0) {
      return {
        available: false,
        remainingCapacity: 0,
        reason: scheduleCheck.reason || 'Listing is closed for this window.',
      };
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

    const remainingCapacity = Math.max(0, scheduleCheck.effectiveCapacity - overlappingCount);
    return {
      available: overlappingCount < scheduleCheck.effectiveCapacity,
      remainingCapacity,
      reason:
        overlappingCount >= scheduleCheck.effectiveCapacity
          ? `All ${scheduleCheck.effectiveCapacity} slot(s) are already booked or held during this window. Try an adjacent time slot.`
          : undefined,
    };
  }

  async searchPublicListings(
    tenantId: string,
    filters: SearchQuery
  ): Promise<{
    results: Array<PublicParkingProjection & { windowAvailable: boolean; remainingCapacity: number }>;
    total: number;
    page: number;
    totalPages: number;
    priceWarning: string | null;
  }> {
    const areaQuery = (filters.area || filters.destination || '').trim().toLowerCase();
    const category = normalizeCategoryFilter(filters.vehicle);
    let minPrice: number | null = null;
    let maxPrice: number | null = null;
    let priceWarning: string | null = null;

    if (filters.minPrice !== undefined && filters.minPrice.trim() !== '') {
      const parsed = Number(filters.minPrice.trim());
      if (Number.isFinite(parsed) && parsed > 0) minPrice = parsed;
    }

    if (filters.maxPrice !== undefined && filters.maxPrice.trim() !== '') {
      const parsed = Number(filters.maxPrice.trim());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        priceWarning = 'Invalid max price ignored. Showing all prices.';
      } else {
        maxPrice = parsed;
      }
    }

    const refKey = Object.keys(DESTINATION_COORDS).find((k) => areaQuery.includes(k));
    const refCoords = refKey ? DESTINATION_COORDS[refKey] : DESTINATION_COORDS.panchavati;

    const publicSpaces = await listingRepository.listPublic(this.db, tenantId);
    const filtered = publicSpaces.filter((item) => {
      const matchArea =
        !areaQuery ||
        item.area.toLowerCase().includes(areaQuery) ||
        item.title.toLowerCase().includes(areaQuery) ||
        item.landmarkNote.toLowerCase().includes(areaQuery);

      const matchVehicle =
        !category ||
        supportsVehicleCategory(
          {
            ...item,
            tenantId,
            ownerId: '',
            status: 'approved',
            available: true,
            suspendedByAdmin: false,
            updatedAt: item.createdAt,
          },
          category
        );

      const matchMin = minPrice === null || item.pricePerHour >= minPrice;
      const matchMax = maxPrice === null || item.pricePerHour <= maxPrice;
      const matchVerified =
        !filters.verifiedOnly ||
        item.verificationTier === 'private_verified' ||
        item.verificationTier === 'authority_approved';

      const requestedFacilities = filters.facilities || [];
      const matchFacilities =
        requestedFacilities.length === 0 ||
        requestedFacilities.every((fac) => {
          const fMap = item.facilities as Record<string, boolean | undefined> | undefined;
          if (fMap && fMap[fac] === true) return true;
          const haystack = `${item.title} ${item.description} ${item.landmarkNote}`.toLowerCase();
          return haystack.includes(fac.toLowerCase());
        });

      return matchArea && matchVehicle && matchMin && matchMax && matchVerified && matchFacilities;
    });

    const enriched: Array<
      PublicParkingProjection & { windowAvailable: boolean; remainingCapacity: number }
    > = [];

    for (const item of filtered) {
      const distanceKm = item.approxCoords
        ? haversineDistanceKm(
            refCoords.lat,
            refCoords.lng,
            item.approxCoords.lat,
            item.approxCoords.lng
          )
        : undefined;

      let windowAvailable = true;
      let remainingCapacity = item.capacity;
      if (filters.date && filters.startTime && filters.endTime) {
        const check = await this.checkSlotAvailability(
          tenantId,
          item.id,
          filters.date,
          filters.startTime,
          filters.endTime,
          category || 'car'
        );
        windowAvailable = check.available;
        remainingCapacity = check.remainingCapacity;
      }

      if (!filters.hideUnavailable || windowAvailable) {
        enriched.push({
          ...item,
          distanceKm,
          windowAvailable,
          remainingCapacity,
        });
      }
    }

    const sortBy = filters.sort || 'price';
    enriched.sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'price_desc') {
        return b.pricePerHour - a.pricePerHour;
      }
      if (sortBy === 'distance') {
        return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
      }
      if (sortBy === 'availability') {
        return b.remainingCapacity - a.remainingCapacity;
      }
      return a.pricePerHour - b.pricePerHour;
    });

    const limit = Math.min(
      MAX_SEARCH_PAGE_SIZE,
      Math.max(1, Number(filters.limit) || MAX_SEARCH_PAGE_SIZE)
    );
    const total = enriched.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(totalPages, Math.max(1, Number(filters.page) || 1));
    const paginatedRaw = enriched.slice((page - 1) * limit, page * limit);
    const reviewStats = await reviewRepository.getStatsByParkingIds(
      this.db,
      tenantId,
      paginatedRaw.map((p) => p.id)
    );
    const paginated = paginatedRaw.map((p) => {
      const stat = reviewStats.get(p.id);
      return stat ? { ...p, ...stat } : p;
    });

    return { results: paginated, total, page, totalPages, priceWarning };
  }

  async getPublicListingById(tenantId: string, id: string): Promise<PublicParkingProjection> {
    const listing = await listingRepository.findPublicById(this.db, tenantId, id);
    if (!listing) {
      throw AppError.notFound('Listing not found or unavailable.');
    }
    const stats = await reviewRepository.getStatsByParkingIds(this.db, tenantId, [listing.id]);
    const stat = stats.get(listing.id);
    return stat ? { ...listing, ...stat } : listing;
  }
}
