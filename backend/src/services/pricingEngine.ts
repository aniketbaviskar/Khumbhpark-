import { ParkingSpace, PricingSnapshot, VehicleCategory } from '../models/types.ts';
import { AppError } from '../utils/appError.ts';
import { toMinutes } from '../utils/time.ts';

export const BILLING_RULE_DESCRIPTION =
  'Fractional hours round up to the next billable hour (e.g., 2h 20m = 3 billable hours).';

export const DESTINATION_COORDS: Record<string, { lat: number; lng: number }> = {
  panchavati: { lat: 20.0063, lng: 73.7924 },
  ramkund: { lat: 20.0084, lng: 73.7916 },
  tapovan: { lat: 20.0012, lng: 73.8065 },
  trimbakeshwar: { lat: 19.9322, lng: 73.5306 },
  'trimbak road': { lat: 19.9795, lng: 73.7290 },
  'nashik road': { lat: 19.9562, lng: 73.8371 },
  dwarka: { lat: 19.9942, lng: 73.7985 },
  'gangapur road': { lat: 20.0117, lng: 73.7604 },
  'college road': { lat: 20.0056, lng: 73.7615 },
  satpur: { lat: 19.9937, lng: 73.7267 },
  cidco: { lat: 19.9698, lng: 73.7574 },
  adgaon: { lat: 20.0434, lng: 73.8548 },
  makhmalabad: { lat: 20.0389, lng: 73.7828 },
};

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function resolveVehicleRate(space: ParkingSpace, category: VehicleCategory): number {
  const cfg = space.pricingConfig;
  if (category === 'two_wheeler' && cfg?.bikeRate && cfg.bikeRate > 0) return cfg.bikeRate;
  if (category === 'car' && cfg?.carRate && cfg.carRate > 0) return cfg.carRate;
  if (category === 'suv' && cfg?.suvRate && cfg.suvRate > 0) return cfg.suvRate;
  if ((category === 'tempo' || category === 'bus') && cfg?.tempoRate && cfg.tempoRate > 0) {
    return cfg.tempoRate;
  }
  return space.pricePerHour;
}

export function supportsVehicleCategory(space: ParkingSpace, category: VehicleCategory): boolean {
  if (category === 'two_wheeler') {
    return space.vehicleType === 'bike' || space.vehicleType === 'both';
  }
  if (category === 'car') {
    return space.vehicleType === 'car' || space.vehicleType === 'both';
  }
  if (category === 'suv') {
    if (space.suvCapacity && space.suvCapacity > 0) return true;
    return space.vehicleType === 'car' || space.vehicleType === 'both';
  }
  if (category === 'tempo' || category === 'bus') {
    const others = (space.otherCategories || []).map((s) => s.toLowerCase());
    return others.some((o) => o.includes(category));
  }
  return false;
}

export function validateScheduleAndCapacity(
  space: ParkingSpace,
  date: string,
  startTime: string,
  endTime: string,
  vehicleCategory: VehicleCategory
): { effectiveCapacity: number; reason?: string } {
  if (!supportsVehicleCategory(space, vehicleCategory)) {
    return {
      effectiveCapacity: 0,
      reason: `This property does not permit ${vehicleCategory.replace('_', ' ')} vehicles.`,
    };
  }

  const schedule = space.availabilitySchedule;
  if (schedule) {
    if (Array.isArray(schedule.blockedDates) && schedule.blockedDates.includes(date)) {
      return {
        effectiveCapacity: 0,
        reason: `Parking is blocked by the host on ${date}.`,
      };
    }

    if (schedule.openTime && schedule.closeTime) {
      const openMins = toMinutes(schedule.openTime);
      const closeMins = toMinutes(schedule.closeTime);
      const reqStart = toMinutes(startTime);
      const reqEnd = toMinutes(endTime);
      if (
        !Number.isNaN(openMins) &&
        !Number.isNaN(closeMins) &&
        (reqStart < openMins || reqEnd > closeMins)
      ) {
        return {
          effectiveCapacity: 0,
          reason: `Requested window is outside operating hours (${schedule.openTime}–${schedule.closeTime}).`,
        };
      }
    }

    const specialDay = schedule.specialDays?.find((d) => d.date === date);
    if (specialDay && typeof specialDay.capacityOverride === 'number') {
      return { effectiveCapacity: Math.max(0, specialDay.capacityOverride) };
    }
  }

  return { effectiveCapacity: space.capacity };
}

export function calculateServerPricing(params: {
  space: ParkingSpace;
  date: string;
  startTime: string;
  endTime: string;
  vehicleCategory: VehicleCategory;
  commissionBps: number;
  taxBps?: number;
}): PricingSnapshot {
  const { space, date, startTime, endTime, vehicleCategory, commissionBps, taxBps = 0 } = params;
  const startMins = toMinutes(startTime);
  const endMins = toMinutes(endTime);
  const durationMinutes = endMins - startMins;

  if (Number.isNaN(startMins) || Number.isNaN(endMins) || durationMinutes <= 0) {
    throw AppError.validation('Departure time must be after arrival time.');
  }

  const billableHours = Math.max(1, Math.ceil(durationMinutes / 60));
  const minHours = space.minHours ?? 1;
  const maxHours = space.maxHours ?? 24;

  if (billableHours < minHours) {
    throw AppError.validation(`Minimum booking duration for this space is ${minHours} hour(s).`);
  }
  if (billableHours > maxHours) {
    throw AppError.validation(`Maximum booking duration for this space is ${maxHours} hour(s).`);
  }

  const hourlyRateInr = resolveVehicleRate(space, vehicleCategory);
  const isSpecialDay = Boolean(space.availabilitySchedule?.specialDays?.some((d) => d.date === date));
  const specialDayMultiplier =
    isSpecialDay && space.pricingConfig?.specialDayMultiplier
      ? space.pricingConfig.specialDayMultiplier
      : 1;

  const baseAmountInr = Math.round(billableHours * hourlyRateInr * specialDayMultiplier);
  const commissionInr = Math.round((baseAmountInr * commissionBps) / 10000);
  const taxInr = Math.round((baseAmountInr * taxBps) / 10000);
  const totalAmountInr = baseAmountInr + taxInr;

  return {
    vehicleCategory,
    hourlyRateInr,
    durationMinutes,
    billableHours,
    specialDayMultiplier,
    baseAmountInr,
    commissionBps,
    commissionInr,
    taxBps,
    taxInr,
    totalAmountInr,
    billingRule: BILLING_RULE_DESCRIPTION,
  };
}
