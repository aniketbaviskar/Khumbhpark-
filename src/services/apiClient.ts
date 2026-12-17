import {
  AbuseReport,
  AuditLogEntry,
  Booking,
  FeedbackEntry,
  InAppNotification,
  KumbhEvent,
  ListingAvailabilitySchedule,
  ListingFacilities,
  ListingPricingConfig,
  ManagedArea,
  OwnerDashboardData,
  OwnerPayout,
  OwnerProfile,
  ParkingDocument,
  ParkingPhoto,
  ParkingReview,
  ParkingSpace,
  PaymentRecord,
  PlatformSettings,
  PreferredLanguage,
  PricingSnapshot,
  PublicParkingProjection,
  SupportMessage,
  User,
  VehicleCategory,
  VehicleType,
  VisitorRecord,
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

function resolveApiBaseUrl(): string {
  const raw =
    typeof import.meta.env?.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL
      : '';
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  const isProd = Boolean(import.meta.env?.PROD);
  if (isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleaned)) {
    return '';
  }
  return cleaned;
}

export function buildApiUrl(path: string): string {
  const base = resolveApiBaseUrl();
  return `${base}/api/v1${path}`;
}

async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (cachedCsrfToken && !forceRefresh) return cachedCsrfToken;
  const res = await fetch(buildApiUrl('/auth/csrf'), { credentials: 'include' });
  const body = (await res.json()) as ApiResponse<{ csrfToken: string }>;
  cachedCsrfToken = body.data?.csrfToken || '';
  return cachedCsrfToken;
}

async function apiRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  payload?: unknown,
  retriedCsrf = false
): Promise<{ status: number; body: ApiResponse<T> }> {
  const headers: Record<string, string> = {};
  if (payload !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET') {
    const token = await ensureCsrfToken(retriedCsrf);
    if (token) headers['X-CSRF-Token'] = token;
  }

  const res = await fetch(buildApiUrl(path), {
    method,
    credentials: 'include',
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
  });

  const body = (await res.json()) as ApiResponse<T>;
  if (res.status === 403 && body.code === 'CSRF_INVALID' && !retriedCsrf && method !== 'GET') {
    cachedCsrfToken = '';
    return apiRequest<T>(method, path, payload, true);
  }
  return { status: res.status, body };
}

export interface PhotoUploadSignature {
  configured: true;
  authorizationId: string;
  folderMode: 'full_public_id' | 'classic_folder';
  uploadUrl: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder?: string;
  publicId: string;
  expectedFullPublicId: string;
  allowedFormats: string;
  overwrite: 'false';
  transformation: string;
  maxFileSizeBytes: number;
  expiresAt: string;
  signatureExpiresAt?: string;
  attachmentExpiresAt?: string;
}

export interface CloudinaryUploadResult {
  secure_url: string;
  public_id: string;
  bytes: number;
  format: string;
  width: number;
  height: number;
}

export async function uploadPhotoToCloudinary(
  file: File,
  auth: PhotoUploadSignature
): Promise<CloudinaryUploadResult> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', auth.apiKey);
  formData.append('timestamp', String(auth.timestamp));
  formData.append('signature', auth.signature);
  if (auth.folder) {
    formData.append('folder', auth.folder);
  }
  formData.append('public_id', auth.publicId);
  formData.append('allowed_formats', auth.allowedFormats);
  formData.append('overwrite', auth.overwrite);
  formData.append('transformation', auth.transformation);

  const res = await fetch(auth.uploadUrl, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Cloudinary upload failed (${res.status}).`);
  }

  return (await res.json()) as CloudinaryUploadResult;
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
  ownerName?: string;
  contactPhone?: string;
  state?: string;
  district?: string;
  city?: string;
  fullAddress?: string;
  pinCode?: string;
  propertyType?: ParkingSpace['propertyType'];
  carCapacity?: number;
  bikeCapacity?: number;
  suvCapacity?: number;
  otherCategories?: string[];
  minHours?: number;
  maxHours?: number;
  pricingConfig?: ListingPricingConfig;
  facilities?: ListingFacilities;
  availabilitySchedule?: ListingAvailabilitySchedule;
  saveAsDraft?: boolean;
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
  logoutAll: () => apiRequest('POST', '/auth/logout-all'),
  requestPasswordReset: (email: string) =>
    apiRequest('POST', '/auth/password-reset/request', { email }),
  confirmPasswordReset: (token: string, newPassword: string) =>
    apiRequest('POST', '/auth/password-reset/confirm', { token, newPassword }),
  updateProfile: (input: {
    name: string;
    phone: string;
    defaultVehicleNumber?: string;
    preferredLanguage?: PreferredLanguage;
  }) => apiRequest<{ user: SafeUser }>('PATCH', '/users/me', input),
  deleteAccount: () => apiRequest('DELETE', '/users/me'),

  listAreas: () => apiRequest<{ areas: ManagedArea[] }>('GET', '/areas'),
  searchListings: (params: URLSearchParams) =>
    apiRequest<{
      results: Array<PublicParkingProjection & { windowAvailable: boolean; remainingCapacity: number }>;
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
  getOwnerDashboard: () => apiRequest<OwnerDashboardData>('GET', '/owner/dashboard'),
  getOwnerProfile: () => apiRequest<{ profile: OwnerProfile | null }>('GET', '/owner/profile'),
  upsertOwnerProfile: (input: {
    propertyType: OwnerProfile['propertyType'];
    payoutUpi?: string;
    payoutAccountNote?: string;
    bankAccountNumber?: string;
  }) => apiRequest<{ profile: OwnerProfile }>('PUT', '/owner/profile', input),
  createListing: (input: ListingPayload) =>
    apiRequest<{ listing: ParkingSpace }>('POST', '/owner/listings', input),
  updateListing: (id: string, input: ListingPayload) =>
    apiRequest<{ listing: ParkingSpace }>('PUT', `/owner/listings/${id}`, input),
  toggleListingAvailability: (id: string) =>
    apiRequest<{ listing: ParkingSpace }>('PATCH', `/owner/listings/${id}/availability`),
  updateListingSchedule: (
    id: string,
    input: { availabilitySchedule: ListingAvailabilitySchedule; capacity?: number }
  ) => apiRequest<{ listing: ParkingSpace }>('PATCH', `/owner/listings/${id}/schedule`, input),
  deleteListing: (id: string) => apiRequest('DELETE', `/owner/listings/${id}`),
  listListingDocuments: (id: string) =>
    apiRequest<{ documents: ParkingDocument[] }>('GET', `/owner/listings/${id}/documents`),
  submitListingDocument: (
    id: string,
    input: { docType: ParkingDocument['docType']; docLabel: string; fileRef: string }
  ) => apiRequest<{ document: ParkingDocument }>('POST', `/owner/listings/${id}/documents`, input),
  requestPhotoUploadSignature: (input: {
    listingId?: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    fileHeaderHex: string;
    existingPhotoCount?: number;
  }) => apiRequest<PhotoUploadSignature>('POST', '/owner/media/photo-signature', input),

  quoteBooking: (input: {
    parkingId: string;
    date: string;
    startTime: string;
    endTime: string;
    vehicleCategory?: VehicleCategory;
  }) =>
    apiRequest<{
      available: boolean;
      remainingCapacity: number;
      reason?: string;
      pricing: PricingSnapshot | null;
    }>('POST', '/bookings/quote', input),
  requestBooking: (input: {
    parkingId: string;
    date: string;
    startTime: string;
    endTime: string;
    vehicleNumber: string;
    idempotencyKey: string;
    vehicleCategory?: VehicleCategory;
  }) => apiRequest<{ booking: Booking }>('POST', '/bookings', input),
  listMyBookings: () => apiRequest<{ bookings: Booking[] }>('GET', '/bookings/me'),
  cancelBooking: (id: string) => apiRequest<{ booking: Booking }>('POST', `/bookings/${id}/cancel`),
  extendBooking: (id: string, newEndTime: string) =>
    apiRequest<{ booking: Booking }>('POST', `/bookings/${id}/extend`, { newEndTime }),
  listOwnerBookings: () => apiRequest<{ bookings: Booking[] }>('GET', '/owner/bookings'),
  decideBooking: (id: string, decision: 'accepted' | 'rejected', reason?: string) =>
    apiRequest<{ booking: Booking }>('POST', `/owner/bookings/${id}/decision`, { decision, reason }),
  checkInBooking: (id: string, qrToken?: string) =>
    apiRequest<{ booking: Booking }>('POST', `/owner/bookings/${id}/check-in`, { qrToken }),
  checkOutBooking: (id: string) =>
    apiRequest<{ booking: Booking }>('POST', `/owner/bookings/${id}/check-out`),

  listNotifications: () =>
    apiRequest<{ notifications: InAppNotification[] }>('GET', '/notifications'),
  markNotificationsRead: () => apiRequest('POST', '/notifications/read'),
  submitReport: (targetType: 'listing' | 'user', targetId: string, reason: string) =>
    apiRequest<{ report: AbuseReport }>('POST', '/reports', { targetType, targetId, reason }),
  submitSupportMessage: (input: {
    name: string;
    email: string;
    topic: SupportMessage['topic'];
    message: string;
  }) => apiRequest<{ supportMessage: SupportMessage }>('POST', '/support/messages', input),
  listParkingReviews: (parkingId: string) =>
    apiRequest<{ reviews: ParkingReview[]; averageRating: number; reviewCount: number }>(
      'GET',
      `/listings/${parkingId}/reviews`
    ),
  createBookingReview: (bookingId: string, input: { rating: number; comment: string }) =>
    apiRequest<{ review: ParkingReview }>('POST', `/bookings/${bookingId}/review`, input),

  createPaymentOrder: (bookingId: string) =>
    apiRequest<{
      payment: PaymentRecord;
      gatewayMode: 'razorpay' | 'sandbox';
      razorpayKeyId?: string;
    }>('POST', '/payments/orders', { bookingId }),
  verifyPayment: (input: {
    bookingId: string;
    orderId: string;
    paymentId: string;
    signature?: string;
  }) => apiRequest<{ payment: PaymentRecord }>('POST', '/payments/verify', input),
  listMyPayments: () => apiRequest<{ payments: PaymentRecord[] }>('GET', '/payments/me'),

  adminOverview: () =>
    apiRequest<{
      counts: Record<string, number>;
      financials?: {
        gmvInr: number;
        platformCommissionInr: number;
        paidBookingsCount: number;
        settledPayoutsInr: number;
      };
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
  adminUpdateListingCapacity: (id: string, capacity: number, reason: string) =>
    apiRequest<{ listing: ParkingSpace }>('PATCH', `/admin/listings/${id}/capacity`, {
      capacity,
      reason,
    }),
  adminListDocuments: (status?: 'pending' | 'verified' | 'rejected') =>
    apiRequest<{ documents: ParkingDocument[] }>(
      'GET',
      `/admin/documents${status ? `?status=${status}` : ''}`
    ),
  adminVerifyDocument: (id: string, status: 'verified' | 'rejected', notes?: string) =>
    apiRequest<{ document: ParkingDocument }>('POST', `/admin/documents/${id}/verify`, {
      status,
      notes,
    }),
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
  adminExportCsv: async (scope: 'listings' | 'bookings'): Promise<{ ok: boolean; csv?: string }> => {
    const res = await fetch(buildApiUrl(`/admin/exports/${scope}`), { credentials: 'include' });
    if (!res.ok) return { ok: false };
    return { ok: true, csv: await res.text() };
  },
  adminGetSettings: () => apiRequest<{ settings: PlatformSettings }>('GET', '/admin/settings'),
  adminUpdateSettings: (input: {
    commissionBps: number;
    taxBps: number;
    bookingHoldMinutes: number;
    cancellationFreeHours: number;
  }) => apiRequest<{ settings: PlatformSettings }>('PUT', '/admin/settings', input),
  adminListPayouts: () => apiRequest<{ payouts: OwnerPayout[] }>('GET', '/admin/payouts'),
  adminCreatePayout: (input: { ownerId: string; amountInr: number; referenceNote: string }) =>
    apiRequest<{ payout: OwnerPayout }>('POST', '/admin/payouts', input),
  adminListSupportMessages: () =>
    apiRequest<{ supportMessages: SupportMessage[] }>('GET', '/admin/support-messages'),
  adminResolveSupportMessage: (id: string, status: 'in_progress' | 'resolved', note: string) =>
    apiRequest<{ supportMessage: SupportMessage }>('POST', `/admin/support-messages/${id}/resolve`, {
      status,
      note,
    }),

  // Visitors collection
  getMyVisitorProfile: () => apiRequest<{ visitor: VisitorRecord }>('GET', '/visitors/me'),
  updateMyVisitorProfile: (input: {
    name: string;
    phone: string;
    defaultVehicleNumber?: string;
    preferredLanguage?: PreferredLanguage;
  }) => apiRequest<{ visitor: VisitorRecord }>('PATCH', '/visitors/me', input),
  adminListVisitors: (params?: URLSearchParams) =>
    apiRequest<{ visitors: VisitorRecord[] }>(
      'GET',
      `/visitors${params ? `?${params.toString()}` : ''}`
    ),
  adminUpdateVisitorStatus: (id: string, status: 'active' | 'suspended', reason: string) =>
    apiRequest<{ visitor: VisitorRecord }>('PATCH', `/visitors/${id}/status`, { status, reason }),

  // Events collection
  listEvents: (params?: URLSearchParams) =>
    apiRequest<{ events: KumbhEvent[] }>(
      'GET',
      `/events${params ? `?${params.toString()}` : ''}`
    ),
  createEvent: (input: {
    title: string;
    category: KumbhEvent['category'];
    date: string;
    startTime: string;
    endTime: string;
    locationArea: string;
    description: string;
    expectedCrowdLevel: KumbhEvent['expectedCrowdLevel'];
    parkingAdvisory: string;
    status?: KumbhEvent['status'];
  }) => apiRequest<{ event: KumbhEvent }>('POST', '/events', input),
  updateEvent: (id: string, patch: Partial<KumbhEvent>) =>
    apiRequest<{ event: KumbhEvent }>('PATCH', `/events/${id}`, patch),
  deleteEvent: (id: string) => apiRequest('DELETE', `/events/${id}`),

  // Feedback collection
  submitFeedback: (input: {
    category: FeedbackEntry['category'];
    rating: number;
    subject: string;
    message: string;
    bookingRef?: string;
  }) => apiRequest<{ feedback: FeedbackEntry }>('POST', '/feedback', input),
  listMyFeedback: () => apiRequest<{ feedback: FeedbackEntry[] }>('GET', '/feedback/me'),
  adminListFeedback: () => apiRequest<{ feedback: FeedbackEntry[] }>('GET', '/feedback'),
  adminUpdateFeedback: (id: string, status: FeedbackEntry['status'], adminNote?: string) =>
    apiRequest<{ feedback: FeedbackEntry }>('PATCH', `/feedback/${id}`, { status, adminNote }),
  deleteFeedback: (id: string) => apiRequest('DELETE', `/feedback/${id}`),
};
