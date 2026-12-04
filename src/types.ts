export type UserRole = 'visitor' | 'owner' | 'admin';
export type ActorRole = UserRole | 'guest';

export type UserStatus = 'active' | 'suspended' | 'deleted';

export type VehicleType = 'car' | 'bike' | 'both';

export type ListingStatus = 'pending' | 'approved' | 'rejected' | 'removed';

export type BookingStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'completed';

export type ReportStatus = 'open' | 'reviewed' | 'closed';

export interface User {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  passwordHash?: string;
  role: UserRole;
  status: UserStatus;
  defaultVehicleNumber?: string;
  createdAt: string;
}

export interface ParkingPhoto {
  id: string;
  name: string;
  dataUrl: string;
  sizeBytes: number;
}

export interface ParkingSpace {
  id: string;
  tenantId: string;
  ownerId: string;
  title: string;
  area: string;
  landmarkNote: string;
  description: string;
  vehicleType: VehicleType;
  pricePerHour: number;
  capacity: number;
  status: ListingStatus;
  available: boolean;
  suspendedByAdmin: boolean;
  rejectionReason?: string;
  approxCoords?: { lat: number; lng: number };
  photos?: ParkingPhoto[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicParkingProjection {
  id: string;
  title: string;
  area: string;
  landmarkNote: string;
  description: string;
  vehicleType: VehicleType;
  pricePerHour: number;
  capacity: number;
  hostDisplayName: string;
  approxCoords?: { lat: number; lng: number };
  photos?: ParkingPhoto[];
  createdAt: string;
}

export interface Booking {
  id: string;
  tenantId: string;
  referenceCode: string;
  parkingId: string;
  visitorId: string;
  date: string; // YYYY-MM-DD (IST)
  startTime: string; // HH:MM (24h)
  endTime: string; // HH:MM (24h)
  vehicleNumber: string;
  status: BookingStatus;
  estimatedAmountInr: number;
  decisionReason?: string;
  flaggedForAdminReview?: boolean;
  idempotencyKey: string;
  createdAt: string;
  decidedAt?: string;
  // Role-scoped projection fields returned by backend API
  listingTitle?: string;
  listingArea?: string;
  hostName?: string;
  hostPhone?: string;
  visitorName?: string;
  visitorPhone?: string;
}

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  actorId: string;
  actorName: string;
  actorRole: ActorRole;
  action: string;
  targetType: 'user' | 'listing' | 'booking' | 'report' | 'system';
  targetId: string;
  targetLabel: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  timestamp: string;
}

export interface AbuseReport {
  id: string;
  tenantId: string;
  reporterIds: string[];
  targetType: 'listing' | 'user';
  targetId: string;
  targetLabel: string;
  reasons: string[];
  reportCount: number;
  status: ReportStatus;
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InAppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  variant: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  createdAt: string;
}

export interface ManagedArea {
  id: string;
  name: string;
  zoneNote: string;
  active: boolean;
}

export interface LoginAttemptRecord {
  failures: number[]; // timestamps in ms
  lockedUntil?: number; // timestamp in ms
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  status: number; // 200, 201, 400, 401, 403, 404, 409, 422, 429
  message: string;
  data?: T;
}
