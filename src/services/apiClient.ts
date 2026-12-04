import {
  AbuseReport,
  AuditLogEntry,
  Booking,
  InAppNotification,
  ManagedArea,
  ParkingPhoto,
  ParkingSpace,
  PublicParkingProjection,
  User,
  VehicleType,
} from '../types';

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  code?: string;
  data?: T;
  errors?: Array<{ field: string; message: string }>;
}

export type SafeUser = Omit<User, 'passwordHash'>;

let cachedCsrfToken = '';

async function ensureCsrfToken(): Promise<string> {
  if (cachedCsrfToken) return cachedCsrfToken;
  const res = await fetch('/api/v1/auth/csrf', { credentials: 'include' });
  const body = (await res.json()) as ApiResponse<{ csrfToken: string }>;
  cachedCsrfToken = body.data?.csrfToken || '';
  return cachedCsrfToken;
}

async function apiRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  payload?: unknown
): Promise<{ status: number; body: ApiResponse<T> }> {
  const headers: Record<string, string> = {};
  if (payload !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET') {
    const token = await ensureCsrfToken();
    if (token) headers['X-CSRF-Token'] = token;
  }

  const res = await fetch(`/api/v1${path}`, {
    method,
    credentials: 'include',
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
  });

  const body = (await res.json()) as ApiResponse<T>;
  return { status: res.status, body };
}

export interface ListingPayload {
  title: string;
  area: string;
  landmarkNote: string;
  description: string;
  vehicleType: VehicleType;
  pricePerHour: number;
  capacity: number;
  approxCoords?: { lat: number; lng: number };
  photos?: ParkingPhoto[];
}

export const kumbhparkApi = {
  health: () => apiRequest<{ status: string; db: string; tenantId: string }>('GET', '/health'),
  getMe: () => apiRequest<{ user: SafeUser | null }>('GET', '/auth/me'),
  register: (input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: 'visitor' | 'owner';
  }) => apiRequest<{ user: SafeUser }>('POST', '/auth/register', input),
  login: (email: string, password: string) =>
    apiRequest<{ user: SafeUser }>('POST', '/auth/login', { email, password }),
  demoLogin: (role: 'visitor' | 'owner' | 'admin') =>
    apiRequest<{ user: SafeUser }>('POST', '/auth/demo-login', { role }),
  logout: () => apiRequest('POST', '/auth/logout'),
  requestPasswordReset: (email: string) =>
    apiRequest('POST', '/auth/password-reset/request', { email }),
  confirmPasswordReset: (token: string, newPassword: string) =>
    apiRequest('POST', '/auth/password-reset/confirm', { token, newPassword }),
  updateProfile: (input: { name: string; phone: string; defaultVehicleNumber?: string }) =>
    apiRequest<{ user: SafeUser }>('PATCH', '/users/me', input),
  deleteAccount: () => apiRequest('DELETE', '/users/me'),

  listAreas: () => apiRequest<{ areas: ManagedArea[] }>('GET', '/areas'),
  searchListings: (params: URLSearchParams) =>
    apiRequest<{
      results: Array<PublicParkingProjection & { windowAvailable: boolean }>;
      total: number;
      page: number;
      totalPages: number;
      priceWarning: string | null;
    }>('GET', `/listings?${params.toString()}`),
  getListing: (id: string) => apiRequest<{ listing: PublicParkingProjection }>('GET', `/listings/${id}`),
  checkAvailability: (id: string, params: URLSearchParams) =>
    apiRequest<{ available: boolean; remainingCapacity: number; reason?: string }>(
      'GET',
      `/listings/${id}/availability?${params.toString()}`
    ),

  listOwnedListings: () => apiRequest<{ listings: ParkingSpace[] }>('GET', '/owner/listings'),
  createListing: (input: ListingPayload) =>
    apiRequest<{ listing: ParkingSpace }>('POST', '/owner/listings', input),
  updateListing: (id: string, input: ListingPayload) =>
    apiRequest<{ listing: ParkingSpace }>('PUT', `/owner/listings/${id}`, input),
  toggleListingAvailability: (id: string) =>
    apiRequest<{ listing: ParkingSpace }>('PATCH', `/owner/listings/${id}/availability`),
  deleteListing: (id: string) => apiRequest('DELETE', `/owner/listings/${id}`),

  requestBooking: (input: {
    parkingId: string;
    date: string;
    startTime: string;
    endTime: string;
    vehicleNumber: string;
    idempotencyKey: string;
  }) => apiRequest<{ booking: Booking }>('POST', '/bookings', input),
  listMyBookings: () => apiRequest<{ bookings: Booking[] }>('GET', '/bookings/me'),
  cancelBooking: (id: string) => apiRequest<{ booking: Booking }>('POST', `/bookings/${id}/cancel`),
  listOwnerBookings: () => apiRequest<{ bookings: Booking[] }>('GET', '/owner/bookings'),
  decideBooking: (id: string, decision: 'accepted' | 'rejected', reason?: string) =>
    apiRequest<{ booking: Booking }>('POST', `/owner/bookings/${id}/decision`, { decision, reason }),

  listNotifications: () =>
    apiRequest<{ notifications: InAppNotification[] }>('GET', '/notifications'),
  markNotificationsRead: () => apiRequest('POST', '/notifications/read'),
  submitReport: (targetType: 'listing' | 'user', targetId: string, reason: string) =>
    apiRequest<{ report: AbuseReport }>('POST', '/reports', { targetType, targetId, reason }),

  adminOverview: () =>
    apiRequest<{
      counts: Record<string, number>;
      areaCounts: Array<{ name: string; total: number; approved: number }>;
    }>('GET', '/admin/overview'),
  adminListings: (params?: URLSearchParams) =>
    apiRequest<{ listings: ParkingSpace[] }>(
      'GET',
      `/admin/listings${params ? `?${params.toString()}` : ''}`
    ),
  adminModerateListing: (id: string, decision: 'approved' | 'rejected', reason?: string) =>
    apiRequest<{ listing: ParkingSpace }>('POST', `/admin/listings/${id}/moderate`, {
      decision,
      reason,
    }),
  adminSuspendListing: (id: string, reason: string) =>
    apiRequest<{ listing: ParkingSpace }>('POST', `/admin/listings/${id}/suspend`, { reason }),
  adminUsers: (params?: URLSearchParams) =>
    apiRequest<{ users: SafeUser[] }>(
      'GET',
      `/admin/users${params ? `?${params.toString()}` : ''}`
    ),
  adminSuspendUser: (id: string, reason: string) =>
    apiRequest<{ user: SafeUser }>('POST', `/admin/users/${id}/suspend`, { reason }),
  adminPromoteUser: (id: string, reason: string) =>
    apiRequest<{ user: SafeUser }>('POST', `/admin/users/${id}/promote`, { reason }),
  adminBookings: (params?: URLSearchParams) =>
    apiRequest<{ bookings: Booking[] }>(
      'GET',
      `/admin/bookings${params ? `?${params.toString()}` : ''}`
    ),
  adminOverrideBooking: (id: string, reason: string) =>
    apiRequest<{ booking: Booking }>('POST', `/admin/bookings/${id}/override`, { reason }),
  adminReports: () => apiRequest<{ reports: AbuseReport[] }>('GET', '/admin/reports'),
  adminResolveReport: (id: string, status: 'reviewed' | 'closed', note: string) =>
    apiRequest<{ report: AbuseReport }>('POST', `/admin/reports/${id}/resolve`, { status, note }),
  adminAuditLogs: () => apiRequest<{ auditLogs: AuditLogEntry[] }>('GET', '/admin/audit-logs'),
};
