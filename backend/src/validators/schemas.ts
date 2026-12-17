import {
  ALLOWED_PHOTO_MIMES,
  MAX_LISTING_DESCRIPTION_LENGTH,
  MAX_LISTING_PHOTOS,
  MAX_PHOTO_SIZE_BYTES,
  VEHICLE_TYPES,
} from '../constants/index.ts';
import {
  ListingAvailabilitySchedule,
  ListingFacilities,
  ListingPricingConfig,
  ParkingPhoto,
  ParkingSpace,
  VehicleCategory,
  VehicleType,
} from '../models/types.ts';
import { AppError, FieldError } from '../utils/appError.ts';
import { validateBase64ImageHeader } from '../services/mediaService.ts';
import {
  computeHoursBetween,
  isFutureSlotIST,
  isValidDateYMD,
  toMinutes,
} from '../utils/time.ts';

export interface ListingValidationContext {
  expectedCloudName?: string;
  expectedTenantId?: string;
  expectedOwnerId?: string;
  listingId?: string;
}

const ALLOWED_CLOUDINARY_FORMATS = new Set(['jpg', 'jpeg', 'png']);
const CLOUDINARY_PUBLIC_ID_REGEX =
  /^kumbhpark\/[a-zA-Z0-9_-]+\/(listings\/[a-zA-Z0-9_-]+|owners\/[a-zA-Z0-9_-]+\/drafts)\/[a-zA-Z0-9_-]+$/;

function validateCloudinaryPhoto(
  photo: Record<string, unknown>,
  sizeBytes: number,
  context?: ListingValidationContext
): ParkingPhoto | string {
  const expectedCloudName = context?.expectedCloudName?.trim() || '';
  if (!expectedCloudName) {
    return 'Cloudinary photo URLs are not accepted when Cloudinary is unconfigured.';
  }

  const rawUrl = typeof photo.url === 'string' ? photo.url.trim() : '';
  const publicId = typeof photo.publicId === 'string' ? photo.publicId.trim() : '';
  if (!rawUrl || !publicId) {
    return 'Cloudinary photo must include valid url and publicId.';
  }
  if (publicId.length > 255 || !CLOUDINARY_PUBLIC_ID_REGEX.test(publicId)) {
    return 'Invalid Cloudinary publicId scope.';
  }

  if (context?.expectedTenantId && !publicId.startsWith(`kumbhpark/${context.expectedTenantId}/`)) {
    return 'Cloudinary publicId does not match tenant scope.';
  }

  if (context?.expectedOwnerId && context?.expectedTenantId) {
    const ownerDraftPrefix = `kumbhpark/${context.expectedTenantId}/owners/${context.expectedOwnerId}/drafts/`;
    const listingPrefix = context.listingId
      ? `kumbhpark/${context.expectedTenantId}/listings/${context.listingId}/`
      : null;
    const matchesOwnerScope =
      publicId.startsWith(ownerDraftPrefix) || (listingPrefix ? publicId.startsWith(listingPrefix) : false);
    if (!matchesOwnerScope) {
      return 'Cloudinary publicId does not belong to this owner or listing.';
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return 'Invalid Cloudinary photo URL.';
  }

  if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com') {
    return 'Only HTTPS res.cloudinary.com photo URLs are allowed.';
  }
  if (!parsed.pathname.startsWith(`/${expectedCloudName}/image/upload/`)) {
    return 'Photo URL does not match configured Cloudinary cloud.';
  }
  const escapedPublicId = publicId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactAssetSuffixRegex = new RegExp(`/${escapedPublicId}\\.(jpg|jpeg|png)$`, 'i');
  if (!exactAssetSuffixRegex.test(parsed.pathname)) {
    return 'Photo URL must end with the authorized publicId and a JPEG/PNG extension.';
  }

  const format =
    typeof photo.format === 'string' ? photo.format.trim().toLowerCase() : undefined;
  if (format !== undefined && !ALLOWED_CLOUDINARY_FORMATS.has(format)) {
    return 'Only jpg, jpeg, or png photo formats are accepted.';
  }

  const width =
    photo.width !== undefined ? Number(photo.width) : undefined;
  if (width !== undefined && (!Number.isInteger(width) || width <= 0 || width > 10000)) {
    return 'Invalid photo width metadata.';
  }

  const height =
    photo.height !== undefined ? Number(photo.height) : undefined;
  if (height !== undefined && (!Number.isInteger(height) || height <= 0 || height > 10000)) {
    return 'Invalid photo height metadata.';
  }

  return {
    id: typeof photo.id === 'string' && photo.id ? photo.id : `photo-${Date.now()}`,
    name: typeof photo.name === 'string' ? photo.name.slice(0, 120) : 'photo.jpg',
    url: rawUrl,
    publicId,
    sizeBytes,
    ...(format ? { format } : {}),
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
  };
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().length <= 255;
}

export function normalizeIndianPhone(phone: string): string {
  return String(phone || '').replace(/[\s-]/g, '');
}

export function isValidIndianPhone(phone: string): boolean {
  return /^\d{10}$/.test(normalizeIndianPhone(phone));
}

export function validateRegisterInput(body: Record<string, unknown>) {
  const errors: FieldError[] = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = normalizeIndianPhone(typeof body.phone === 'string' ? body.phone : '');
  const password = typeof body.password === 'string' ? body.password : '';
  const role = body.role;

  if (role !== 'visitor' && role !== 'owner') {
    throw AppError.forbidden('Invalid role selection. Admin accounts cannot be self-registered.');
  }
  if (name.length < 2 || name.length > 120) {
    errors.push({ field: 'name', message: 'Name must be between 2 and 120 characters.' });
  }
  if (!isValidEmail(email)) {
    errors.push({ field: 'email', message: 'Please enter a valid email address.' });
  }
  if (!isValidIndianPhone(phone)) {
    errors.push({
      field: 'phone',
      message: 'Phone number must be exactly 10 digits (Indian mobile format).',
    });
  }
  if (password.length < 8 || password.length > 128) {
    errors.push({ field: 'password', message: 'Password must be between 8 and 128 characters.' });
  }

  if (errors.length > 0) {
    throw AppError.validation(errors[0].message, errors);
  }

  return { name, email, phone, password, role: role as 'visitor' | 'owner' };
}

export function validateLoginInput(body: Record<string, unknown>) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) {
    throw AppError.validation('Email and password are required.', [
      { field: 'email', message: 'Email and password are required.' },
    ]);
  }
  return { email, password };
}

export function validateProfileUpdateInput(body: Record<string, unknown>) {
  const errors: FieldError[] = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const phone = normalizeIndianPhone(typeof body.phone === 'string' ? body.phone : '');
  const defaultVehicleNumber =
    typeof body.defaultVehicleNumber === 'string'
      ? body.defaultVehicleNumber.trim().toUpperCase()
      : undefined;
  const preferredLanguage: 'en' | 'mr' | 'hi' | undefined =
    body.preferredLanguage === 'en' || body.preferredLanguage === 'mr' || body.preferredLanguage === 'hi'
      ? body.preferredLanguage
      : undefined;

  if (name.length < 2 || name.length > 120) {
    errors.push({ field: 'name', message: 'Name must be between 2 and 120 characters.' });
  }
  if (!isValidIndianPhone(phone)) {
    errors.push({ field: 'phone', message: 'Phone number must be 10 digits.' });
  }
  if (defaultVehicleNumber !== undefined && defaultVehicleNumber.length > 32) {
    errors.push({ field: 'defaultVehicleNumber', message: 'Vehicle number max 32 characters.' });
  }

  if (errors.length > 0) {
    throw AppError.validation(errors[0].message, errors);
  }
  return { name, phone, defaultVehicleNumber, preferredLanguage };
}

export function validateListingInput(
  body: Record<string, unknown>,
  context?: ListingValidationContext
) {
  const errors: FieldError[] = [];
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const area = typeof body.area === 'string' ? body.area.trim() : '';
  const landmarkNote =
    typeof body.landmarkNote === 'string' && body.landmarkNote.trim()
      ? body.landmarkNote.trim()
      : `${area} locality`;
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const vehicleType = body.vehicleType as VehicleType;
  const priceRaw = Number(body.pricePerHour);
  const capacityRaw = Number(body.capacity);

  if (!title || title.length > 150) {
    errors.push({ field: 'title', message: 'Title is required (max 150 characters).' });
  }
  if (!area || area.length > 100) {
    errors.push({ field: 'area', message: 'Area is required (max 100 characters).' });
  }
  if (landmarkNote.length > 255) {
    errors.push({ field: 'landmarkNote', message: 'Landmark note max 255 characters.' });
  }
  if (!description) {
    errors.push({ field: 'description', message: 'Description is required.' });
  } else if (description.length > MAX_LISTING_DESCRIPTION_LENGTH) {
    errors.push({
      field: 'description',
      message: `Description must be ${MAX_LISTING_DESCRIPTION_LENGTH} characters or fewer.`,
    });
  }
  if (!VEHICLE_TYPES.includes(vehicleType)) {
    errors.push({ field: 'vehicleType', message: 'Vehicle type must be car, bike, or both.' });
  }
  if (!Number.isFinite(priceRaw) || priceRaw <= 0) {
    errors.push({ field: 'pricePerHour', message: 'Price per hour must be greater than 0.' });
  }
  if (!Number.isFinite(capacityRaw) || capacityRaw < 1 || !Number.isInteger(capacityRaw)) {
    errors.push({ field: 'capacity', message: 'Capacity must be a positive whole number.' });
  }

  let approxCoords: { lat: number; lng: number } | undefined;
  if (body.approxCoords && typeof body.approxCoords === 'object') {
    const coords = body.approxCoords as Record<string, unknown>;
    const lat = Number(coords.lat);
    const lng = Number(coords.lng);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      approxCoords = { lat, lng };
    } else {
      errors.push({ field: 'approxCoords', message: 'Coordinates must be valid latitude/longitude.' });
    }
  }

  let photos: ParkingPhoto[] | undefined;
  if (body.photos !== undefined) {
    if (!Array.isArray(body.photos)) {
      errors.push({ field: 'photos', message: 'Photos must be an array.' });
    } else if (body.photos.length > MAX_LISTING_PHOTOS) {
      errors.push({
        field: 'photos',
        message: `Maximum ${MAX_LISTING_PHOTOS} photos allowed per listing.`,
      });
    } else {
      photos = [];
      for (const p of body.photos) {
        if (!p || typeof p !== 'object') {
          errors.push({ field: 'photos', message: 'Invalid photo entry.' });
          break;
        }
        const photo = p as Record<string, unknown>;
        const sizeBytes = Number(photo.sizeBytes);
        if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_PHOTO_SIZE_BYTES) {
          errors.push({ field: 'photos', message: 'Each photo must be 2 MB or smaller.' });
          break;
        }

        if (typeof photo.url === 'string' && photo.url.trim().length > 0) {
          const validated = validateCloudinaryPhoto(photo, sizeBytes, context);
          if (typeof validated === 'string') {
            errors.push({ field: 'photos', message: validated });
            break;
          }
          photos.push(validated);
          continue;
        }

        const dataUrl = typeof photo.dataUrl === 'string' ? photo.dataUrl : '';
        const mimeMatch = /^data:(image\/(?:jpeg|png));base64,/i.exec(dataUrl);
        if (
          !mimeMatch ||
          !ALLOWED_PHOTO_MIMES.includes(mimeMatch[1].toLowerCase() as 'image/jpeg' | 'image/png') ||
          !validateBase64ImageHeader(mimeMatch[1], dataUrl)
        ) {
          errors.push({ field: 'photos', message: 'Only valid JPEG or PNG photos are accepted.' });
          break;
        }
        photos.push({
          id: typeof photo.id === 'string' && photo.id ? photo.id : `photo-${Date.now()}`,
          name: typeof photo.name === 'string' ? photo.name.slice(0, 120) : 'photo.jpg',
          dataUrl,
          sizeBytes,
        });
      }
    }
  }

  if (errors.length > 0) {
    throw AppError.validation(errors[0].message, errors);
  }

  const minHours = Number.isFinite(Number(body.minHours)) && Number(body.minHours) >= 1
    ? Math.floor(Number(body.minHours))
    : 1;
  const maxHours = Number.isFinite(Number(body.maxHours)) && Number(body.maxHours) >= minHours
    ? Math.floor(Number(body.maxHours))
    : 24;

  const propertyTypeRaw = body.propertyType;
  const propertyType: ParkingSpace['propertyType'] =
    propertyTypeRaw === 'commercial' || propertyTypeRaw === 'society' || propertyTypeRaw === 'open_plot'
      ? propertyTypeRaw
      : 'residential';

  const pricingConfig =
    body.pricingConfig && typeof body.pricingConfig === 'object'
      ? (body.pricingConfig as ListingPricingConfig)
      : undefined;
  const facilities =
    body.facilities && typeof body.facilities === 'object'
      ? (body.facilities as ListingFacilities)
      : undefined;
  const availabilitySchedule =
    body.availabilitySchedule && typeof body.availabilitySchedule === 'object'
      ? (body.availabilitySchedule as ListingAvailabilitySchedule)
      : undefined;

  return {
    title,
    area,
    landmarkNote,
    description,
    vehicleType,
    pricePerHour: Math.round(priceRaw),
    capacity: Math.floor(capacityRaw),
    approxCoords,
    photos,
    ownerName: typeof body.ownerName === 'string' ? body.ownerName.trim().slice(0, 120) : undefined,
    contactPhone: typeof body.contactPhone === 'string' ? normalizeIndianPhone(body.contactPhone) : undefined,
    state: typeof body.state === 'string' ? body.state.trim().slice(0, 80) : undefined,
    district: typeof body.district === 'string' ? body.district.trim().slice(0, 80) : undefined,
    city: typeof body.city === 'string' ? body.city.trim().slice(0, 80) : undefined,
    fullAddress: typeof body.fullAddress === 'string' ? body.fullAddress.trim().slice(0, 500) : undefined,
    pinCode: typeof body.pinCode === 'string' ? body.pinCode.trim().slice(0, 12) : undefined,
    propertyType,
    carCapacity: Number.isFinite(Number(body.carCapacity)) ? Math.max(0, Math.floor(Number(body.carCapacity))) : 0,
    bikeCapacity: Number.isFinite(Number(body.bikeCapacity)) ? Math.max(0, Math.floor(Number(body.bikeCapacity))) : 0,
    suvCapacity: Number.isFinite(Number(body.suvCapacity)) ? Math.max(0, Math.floor(Number(body.suvCapacity))) : 0,
    otherCategories: Array.isArray(body.otherCategories)
      ? body.otherCategories.filter((x): x is string => typeof x === 'string').slice(0, 10)
      : undefined,
    minHours,
    maxHours,
    pricingConfig,
    facilities,
    availabilitySchedule,
    saveAsDraft: Boolean(body.saveAsDraft),
  };
}

export function validateBookingRequestInput(body: Record<string, unknown>) {
  const errors: FieldError[] = [];
  const parkingId = typeof body.parkingId === 'string' ? body.parkingId.trim() : '';
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
  const endTime = typeof body.endTime === 'string' ? body.endTime.trim() : '';
  const vehicleNumber =
    typeof body.vehicleNumber === 'string' ? body.vehicleNumber.trim().toUpperCase() : '';
  const idempotencyKey =
    typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';

  if (!parkingId) {
    errors.push({ field: 'parkingId', message: 'Parking listing ID is required.' });
  }
  if (!isValidDateYMD(date)) {
    errors.push({ field: 'date', message: 'Date must be in YYYY-MM-DD format.' });
  }
  if (Number.isNaN(toMinutes(startTime)) || Number.isNaN(toMinutes(endTime))) {
    errors.push({ field: 'startTime', message: 'Start and end time must be HH:MM (24-hour).' });
  } else if (computeHoursBetween(startTime, endTime) <= 0) {
    errors.push({ field: 'endTime', message: 'End time must be after start time.' });
  } else if (isValidDateYMD(date) && !isFutureSlotIST(date, startTime)) {
    errors.push({
      field: 'startTime',
      message: 'Booking start date and time must be in the future (IST).',
    });
  }
  if (!vehicleNumber || vehicleNumber.length > 32) {
    errors.push({ field: 'vehicleNumber', message: 'Vehicle number is required (max 32 chars).' });
  }
  if (!idempotencyKey || idempotencyKey.length > 128) {
    errors.push({ field: 'idempotencyKey', message: 'Idempotency key is required.' });
  }

  if (errors.length > 0) {
    throw AppError.validation(errors[0].message, errors);
  }

  const vcRaw = body.vehicleCategory;
  const vehicleCategory: VehicleCategory =
    vcRaw === 'two_wheeler' || vcRaw === 'suv' || vcRaw === 'tempo' || vcRaw === 'bus'
      ? vcRaw
      : 'car';
  const holdMinutes =
    Number.isFinite(Number(body.holdMinutes)) && Number(body.holdMinutes) > 0
      ? Math.min(60, Math.floor(Number(body.holdMinutes)))
      : 15;

  return {
    parkingId,
    date,
    startTime,
    endTime,
    vehicleNumber,
    idempotencyKey,
    vehicleCategory,
    holdMinutes,
  };
}

export function validateEventInput(body: Record<string, unknown>) {
  const errors: FieldError[] = [];
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const category = body.category;
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
  const endTime = typeof body.endTime === 'string' ? body.endTime.trim() : '';
  const locationArea = typeof body.locationArea === 'string' ? body.locationArea.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const expectedCrowdLevel = body.expectedCrowdLevel;
  const parkingAdvisory = typeof body.parkingAdvisory === 'string' ? body.parkingAdvisory.trim() : '';
  const status = body.status;

  if (title.length < 3 || title.length > 160) {
    errors.push({ field: 'title', message: 'Event title must be between 3 and 160 characters.' });
  }
  if (
    category !== 'shahi_snan' &&
    category !== 'parvani' &&
    category !== 'procession' &&
    category !== 'advisory'
  ) {
    errors.push({ field: 'category', message: 'Invalid event category.' });
  }
  if (!isValidDateYMD(date)) {
    errors.push({ field: 'date', message: 'Event date must be YYYY-MM-DD.' });
  }
  if (Number.isNaN(toMinutes(startTime)) || Number.isNaN(toMinutes(endTime)) || toMinutes(endTime) <= toMinutes(startTime)) {
    errors.push({ field: 'startTime', message: 'Start and end time must be valid HH:MM with endTime after startTime.' });
  }
  if (locationArea.length < 2 || locationArea.length > 100) {
    errors.push({ field: 'locationArea', message: 'Location area is required.' });
  }
  if (description.length < 5 || description.length > 1000) {
    errors.push({ field: 'description', message: 'Description must be between 5 and 1000 characters.' });
  }
  if (
    expectedCrowdLevel !== 'moderate' &&
    expectedCrowdLevel !== 'high' &&
    expectedCrowdLevel !== 'extreme'
  ) {
    errors.push({ field: 'expectedCrowdLevel', message: 'Crowd level must be moderate, high, or extreme.' });
  }
  if (parkingAdvisory.length < 5 || parkingAdvisory.length > 500) {
    errors.push({ field: 'parkingAdvisory', message: 'Parking advisory must be between 5 and 500 characters.' });
  }
  if (
    status !== undefined &&
    status !== 'scheduled' &&
    status !== 'active' &&
    status !== 'completed' &&
    status !== 'cancelled'
  ) {
    errors.push({ field: 'status', message: 'Invalid event status.' });
  }

  if (errors.length > 0) {
    throw AppError.validation(errors[0].message, errors);
  }

  return {
    title,
    category: category as 'shahi_snan' | 'parvani' | 'procession' | 'advisory',
    date,
    startTime,
    endTime,
    locationArea,
    description,
    expectedCrowdLevel: expectedCrowdLevel as 'moderate' | 'high' | 'extreme',
    parkingAdvisory,
    status: (status as 'scheduled' | 'active' | 'completed' | 'cancelled' | undefined) ?? 'scheduled',
  };
}

export function validateEventUpdateInput(body: Record<string, unknown>) {
  const errors: FieldError[] = [];
  const patch: Record<string, unknown> = {};

  if (body.title !== undefined) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 3 || title.length > 160) {
      errors.push({ field: 'title', message: 'Event title must be between 3 and 160 characters.' });
    } else patch.title = title;
  }
  if (body.category !== undefined) {
    if (
      body.category !== 'shahi_snan' &&
      body.category !== 'parvani' &&
      body.category !== 'procession' &&
      body.category !== 'advisory'
    ) {
      errors.push({ field: 'category', message: 'Invalid event category.' });
    } else patch.category = body.category;
  }
  if (body.date !== undefined) {
    const date = typeof body.date === 'string' ? body.date.trim() : '';
    if (!isValidDateYMD(date)) {
      errors.push({ field: 'date', message: 'Event date must be YYYY-MM-DD.' });
    } else patch.date = date;
  }
  if (body.startTime !== undefined) {
    const startTime = typeof body.startTime === 'string' ? body.startTime.trim() : '';
    if (Number.isNaN(toMinutes(startTime))) {
      errors.push({ field: 'startTime', message: 'Start time must be HH:MM.' });
    } else patch.startTime = startTime;
  }
  if (body.endTime !== undefined) {
    const endTime = typeof body.endTime === 'string' ? body.endTime.trim() : '';
    if (Number.isNaN(toMinutes(endTime))) {
      errors.push({ field: 'endTime', message: 'End time must be HH:MM.' });
    } else patch.endTime = endTime;
  }
  if (body.locationArea !== undefined) {
    const locationArea = typeof body.locationArea === 'string' ? body.locationArea.trim() : '';
    if (locationArea.length < 2 || locationArea.length > 100) {
      errors.push({ field: 'locationArea', message: 'Location area is required.' });
    } else patch.locationArea = locationArea;
  }
  if (body.description !== undefined) {
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (description.length < 5 || description.length > 1000) {
      errors.push({ field: 'description', message: 'Description must be between 5 and 1000 characters.' });
    } else patch.description = description;
  }
  if (body.expectedCrowdLevel !== undefined) {
    if (
      body.expectedCrowdLevel !== 'moderate' &&
      body.expectedCrowdLevel !== 'high' &&
      body.expectedCrowdLevel !== 'extreme'
    ) {
      errors.push({ field: 'expectedCrowdLevel', message: 'Invalid crowd level.' });
    } else patch.expectedCrowdLevel = body.expectedCrowdLevel;
  }
  if (body.parkingAdvisory !== undefined) {
    const parkingAdvisory = typeof body.parkingAdvisory === 'string' ? body.parkingAdvisory.trim() : '';
    if (parkingAdvisory.length < 5 || parkingAdvisory.length > 500) {
      errors.push({ field: 'parkingAdvisory', message: 'Parking advisory must be between 5 and 500 characters.' });
    } else patch.parkingAdvisory = parkingAdvisory;
  }
  if (body.status !== undefined) {
    if (
      body.status !== 'scheduled' &&
      body.status !== 'active' &&
      body.status !== 'completed' &&
      body.status !== 'cancelled'
    ) {
      errors.push({ field: 'status', message: 'Invalid event status.' });
    } else patch.status = body.status;
  }

  if (Object.keys(patch).length === 0 && errors.length === 0) {
    errors.push({ field: 'body', message: 'At least one field is required to update the event.' });
  }
  if (errors.length > 0) {
    throw AppError.validation(errors[0].message, errors);
  }
  return patch as {
    title?: string;
    category?: 'shahi_snan' | 'parvani' | 'procession' | 'advisory';
    date?: string;
    startTime?: string;
    endTime?: string;
    locationArea?: string;
    description?: string;
    expectedCrowdLevel?: 'moderate' | 'high' | 'extreme';
    parkingAdvisory?: string;
    status?: 'scheduled' | 'active' | 'completed' | 'cancelled';
  };
}

export function validateFeedbackInput(body: Record<string, unknown>) {
  const errors: FieldError[] = [];
  const category = body.category;
  const rating = Number(body.rating);
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const bookingRef = typeof body.bookingRef === 'string' ? body.bookingRef.trim().slice(0, 40) : undefined;

  if (
    category !== 'general' &&
    category !== 'parking_experience' &&
    category !== 'app_ux' &&
    category !== 'safety' &&
    category !== 'bug_report'
  ) {
    errors.push({ field: 'category', message: 'Invalid feedback category.' });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.push({ field: 'rating', message: 'Rating must be an integer between 1 and 5.' });
  }
  if (subject.length < 3 || subject.length > 160) {
    errors.push({ field: 'subject', message: 'Subject must be between 3 and 160 characters.' });
  }
  if (message.length < 10 || message.length > 1500) {
    errors.push({ field: 'message', message: 'Message must be between 10 and 1500 characters.' });
  }

  if (errors.length > 0) {
    throw AppError.validation(errors[0].message, errors);
  }

  return {
    category: category as 'general' | 'parking_experience' | 'app_ux' | 'safety' | 'bug_report',
    rating,
    subject,
    message,
    bookingRef: bookingRef || undefined,
  };
}

export function validateFeedbackUpdateInput(body: Record<string, unknown>) {
  const status = body.status;
  if (status !== 'new' && status !== 'reviewed' && status !== 'resolved') {
    throw AppError.validation('Invalid feedback status.', [
      { field: 'status', message: 'Status must be new, reviewed, or resolved.' },
    ]);
  }
  const adminNote =
    typeof body.adminNote === 'string' ? body.adminNote.trim().slice(0, 500) : undefined;
  return {
    status: status as 'new' | 'reviewed' | 'resolved',
    adminNote: adminNote || undefined,
  };
}
