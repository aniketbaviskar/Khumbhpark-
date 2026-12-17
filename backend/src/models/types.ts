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

export type PreferredLanguage = 'en' | 'mr' | 'hi';
export type VehicleCategory = 'two_wheeler' | 'car' | 'suv' | 'tempo' | 'bus';

export interface PricingSnapshot {
  vehicleCategory: VehicleCategory;
  hourlyRateInr: number;
  durationMinutes: number;
  billableHours: number;
  specialDayMultiplier: number;
  baseAmountInr: number;
  commissionBps: number;
  commissionInr: number;
  taxBps: number;
  taxInr: number;
  totalAmountInr: number;
  billingRule: string;
}
export type VerificationType = 'private_verified' | 'authority_approved' | 'pending';
export type DocumentType = 'ownership' | 'authority_approval' | 'identity';
export type DocumentVerificationStatus = 'pending' | 'verified' | 'rejected';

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
  preferredLanguage?: PreferredLanguage;
  sessionVersion?: number;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface VisitorRecord {
  id: string;
  tenantId: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  defaultVehicleNumber?: string;
  preferredLanguage?: PreferredLanguage;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export type WorkflowStage =
  | 'draft'
  | 'pending_verification'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'suspended';

export interface ListingFacilities {
  cctv?: boolean;
  securityGuard?: boolean;
  covered?: boolean;
  lighting?: boolean;
  toilet?: boolean;
  drinkingWater?: boolean;
  evCharging?: boolean;
}

export interface ListingPricingConfig {
  carRate?: number;
  bikeRate?: number;
  suvRate?: number;
  tempoRate?: number;
  specialDayMultiplier?: number;
  specialDayLabel?: string;
}

export interface ListingAvailabilitySchedule {
  openTime: string;
  closeTime: string;
  weeklyDays: string[];
  blockedDates: string[];
  specialDays?: Array<{ date: string; capacityOverride?: number; note?: string }>;
}

export interface OwnerProfile {
  userId: string;
  tenantId: string;
  propertyType: 'residential' | 'commercial' | 'society' | 'open_plot';
  kycStatus: 'pending' | 'verified' | 'rejected';
  payoutUpi?: string;
  payoutAccountNote?: string;
  bankAccountLast4?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerPayout {
  id: string;
  tenantId: string;
  ownerId: string;
  amountInr: number;
  status: 'pending' | 'completed' | 'failed';
  referenceNote?: string;
  createdAt: string;
  settledAt?: string;
}

export interface ParkingDocument {
  id: string;
  tenantId: string;
  parkingId: string;
  ownerId: string;
  docType: DocumentType;
  docLabel: string;
  fileRef: string;
  verificationStatus: DocumentVerificationStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  notes?: string;
  createdAt: string;
}

export type UserDTO = Omit<User, 'passwordHash'>;

export interface ParkingPhoto {
  id: string;
  name: string;
  url?: string;
  publicId?: string;
  dataUrl?: string;
  sizeBytes: number;
  format?: string;
  width?: number;
  height?: number;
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
  workflowStage?: WorkflowStage;
  verificationTier?: VerificationType;
  available: boolean;
  suspendedByAdmin: boolean;
  rejectionReason?: string;
  approxCoords?: { lat: number; lng: number };
  photos?: ParkingPhoto[];
  ownerName?: string;
  contactPhone?: string;
  state?: string;
  district?: string;
  city?: string;
  fullAddress?: string;
  pinCode?: string;
  propertyType?: 'residential' | 'commercial' | 'society' | 'open_plot';
  carCapacity?: number;
  bikeCapacity?: number;
  suvCapacity?: number;
  otherCategories?: string[];
  minHours?: number;
  maxHours?: number;
  pricingConfig?: ListingPricingConfig;
  facilities?: ListingFacilities;
  availabilitySchedule?: ListingAvailabilitySchedule;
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
  verificationTier?: VerificationType;
  facilities?: ListingFacilities;
  operatingHours?: { openTime: string; closeTime: string };
  minHours?: number;
  maxHours?: number;
  pricingConfig?: ListingPricingConfig;
  carCapacity?: number;
  bikeCapacity?: number;
  suvCapacity?: number;
  otherCategories?: string[];
  distanceKm?: number;
  averageRating?: number;
  reviewCount?: number;
  createdAt: string;
}

export interface PlatformSettings {
  tenantId: string;
  commissionBps: number;
  taxBps: number;
  bookingHoldMinutes: number;
  cancellationFreeHours: number;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  tenantId: string;
  bookingId: string;
  visitorId: string;
  provider: 'razorpay' | 'upi' | 'sandbox';
  providerOrderId: string;
  providerPaymentId?: string;
  baseAmountInr: number;
  commissionInr: number;
  taxInr: number;
  totalAmountInr: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'failed' | 'refunded';
  createdAt: string;
  updatedAt: string;
}

export interface ParkingReview {
  id: string;
  tenantId: string;
  parkingId: string;
  bookingId: string;
  visitorId: string;
  visitorName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface SupportMessage {
  id: string;
  tenantId: string;
  referenceCode: string;
  userId?: string;
  name: string;
  email: string;
  topic: 'booking' | 'partner' | 'complaint' | 'other';
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  resolutionNote?: string;
  resolvedBy?: string;
  createdAt: string;
  updatedAt: string;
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
  qrToken?: string;
  checkedInAt?: string;
  checkedOutAt?: string;
  paymentStatus?: 'pending' | 'paid' | 'refunded';
  commissionInr?: number;
  netOwnerInr?: number;
  vehicleCategory?: VehicleCategory;
  billableHours?: number;
  holdExpiresAt?: string;
  pricingSnapshot?: PricingSnapshot;
  extendedCount?: number;
  createdAt: string;
  updatedAt?: string;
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
  updatedAt?: string;
}

export type EventCategory = 'shahi_snan' | 'parvani' | 'procession' | 'advisory';
export type EventStatus = 'scheduled' | 'active' | 'completed' | 'cancelled';
export type CrowdLevel = 'moderate' | 'high' | 'extreme';

export interface KumbhEvent {
  id: string;
  tenantId: string;
  title: string;
  category: EventCategory;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  locationArea: string;
  description: string;
  expectedCrowdLevel: CrowdLevel;
  parkingAdvisory: string;
  status: EventStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type FeedbackCategory = 'general' | 'parking_experience' | 'app_ux' | 'safety' | 'bug_report';
export type FeedbackStatus = 'new' | 'reviewed' | 'resolved';

export interface FeedbackEntry {
  id: string;
  tenantId: string;
  userId: string;
  authorName: string;
  authorEmail: string;
  role: UserRole;
  category: FeedbackCategory;
  rating: number;
  subject: string;
  message: string;
  bookingRef?: string;
  status: FeedbackStatus;
  adminNote?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ManagedArea {
  id: string;
  tenantId: string;
  name: string;
  zoneNote: string;
  active: boolean;
}
