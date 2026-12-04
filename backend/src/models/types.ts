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

export interface Actor {
  id: string;
  role: ActorRole;
  tenantId: string;
  name: string;
  requestId: string;
}

export interface User {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  defaultVehicleNumber?: string;
  createdAt: string;
}

export type UserDTO = Omit<User, 'passwordHash'>;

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
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  vehicleNumber: string;
  status: BookingStatus;
  estimatedAmountInr: number;
  decisionReason?: string;
  flaggedForAdminReview?: boolean;
  idempotencyKey: string;
  createdAt: string;
  decidedAt?: string;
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
  tenantId: string;
  userId: string;
  title: string;
  message: string;
  variant: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  createdAt: string;
}

export interface ManagedArea {
  id: string;
  tenantId: string;
  name: string;
  zoneNote: string;
  active: boolean;
}
