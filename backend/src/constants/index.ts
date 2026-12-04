export const DEFAULT_TENANT_ID = 'nashik-kumbh-2027';

export const USER_ROLES = ['visitor', 'owner', 'admin'] as const;
export const SELF_REGISTER_ROLES = ['visitor', 'owner'] as const;
export const USER_STATUSES = ['active', 'suspended', 'deleted'] as const;
export const VEHICLE_TYPES = ['car', 'bike', 'both'] as const;
export const LISTING_STATUSES = ['pending', 'approved', 'rejected', 'removed'] as const;
export const BOOKING_STATUSES = [
  'pending',
  'accepted',
  'rejected',
  'cancelled',
  'expired',
  'completed',
] as const;
export const REPORT_STATUSES = ['open', 'reviewed', 'closed'] as const;

export const MAX_SEARCH_PAGE_SIZE = 20;
export const MAX_LISTING_DESCRIPTION_LENGTH = 1000;
export const MAX_LISTING_PHOTOS = 3;
export const MAX_PHOTO_SIZE_BYTES = 2 * 1024 * 1024;
export const ALLOWED_PHOTO_MIMES = ['image/jpeg', 'image/png'] as const;

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
export const LOGIN_LOCK_MS = 15 * 60 * 1000; // 15 minutes

export const SESSION_COOKIE_NAME = 'kp_session';
export const CSRF_COOKIE_NAME = 'kp_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';
