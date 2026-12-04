import {
  ALLOWED_PHOTO_MIMES,
  MAX_LISTING_DESCRIPTION_LENGTH,
  MAX_LISTING_PHOTOS,
  MAX_PHOTO_SIZE_BYTES,
  VEHICLE_TYPES,
} from '../constants/index.ts';
import { ParkingPhoto, VehicleType } from '../models/types.ts';
import { AppError, FieldError } from '../utils/appError.ts';
import {
  computeHoursBetween,
  isFutureSlotIST,
  isValidDateYMD,
  toMinutes,
} from '../utils/time.ts';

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
  return { name, phone, defaultVehicleNumber };
}

export function validateListingInput(body: Record<string, unknown>) {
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
        const dataUrl = typeof photo.dataUrl === 'string' ? photo.dataUrl : '';
        const mimeMatch = /^data:(image\/(?:jpeg|png));base64,/i.exec(dataUrl);
        if (!mimeMatch || !ALLOWED_PHOTO_MIMES.includes(mimeMatch[1].toLowerCase() as 'image/jpeg' | 'image/png')) {
          errors.push({ field: 'photos', message: 'Only JPEG or PNG photos are accepted.' });
          break;
        }
        if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_PHOTO_SIZE_BYTES) {
          errors.push({ field: 'photos', message: 'Each photo must be 2 MB or smaller.' });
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

  return {
    parkingId,
    date,
    startTime,
    endTime,
    vehicleNumber,
    idempotencyKey,
  };
}
