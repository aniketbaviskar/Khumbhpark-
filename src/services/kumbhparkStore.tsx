import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  AbuseReport,
  ActionResult,
  AuditLogEntry,
  Booking,
  FeedbackEntry,
  InAppNotification,
  KumbhEvent,
  ListingAvailabilitySchedule,
  ManagedArea,
  OwnerPayout,
  ParkingDocument,
  ParkingReview,
  ParkingSpace,
  PaymentRecord,
  PlatformSettings,
  PreferredLanguage,
  PublicParkingProjection,
  SupportMessage,
  User,
  UserRole,
  VehicleCategory,
} from '../types';
import { kumbhparkApi, ListingPayload, SafeUser } from './apiClient';
import { toMinutes } from '../utils/formatters';

interface SearchFilters {
  area?: string;
  vehicle?: string;
  minPrice?: string;
  maxPrice?: string;
  facilities?: string[];
  verifiedOnly?: boolean;
  sort?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
}

interface KumbhParkContextValue {
  currentUser: SafeUser | null;
  loading: boolean;
  sessionExpiredNotice: string | null;
  clearSessionExpiredNotice: () => void;
  areas: ManagedArea[];
  users: SafeUser[];
  listings: ParkingSpace[];
  publicListings: PublicParkingProjection[];
  bookings: Booking[];
  auditLogs: AuditLogEntry[];
  reports: AbuseReport[];
  notifications: InAppNotification[];
  events: KumbhEvent[];

  // Auth & Profile
  register: (input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: 'visitor' | 'owner';
  }) => Promise<ActionResult<SafeUser>>;
  login: (email: string, password: string) => Promise<ActionResult<SafeUser>>;
  quickSwitchDemoUser: (role: UserRole) => Promise<SafeUser | null>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<ActionResult>;
  requestPasswordReset: (email: string) => Promise<ActionResult>;
  confirmPasswordReset: (token: string, newPassword: string) => Promise<ActionResult>;
  updateProfile: (input: {
    name: string;
    phone: string;
    defaultVehicleNumber?: string;
    preferredLanguage?: PreferredLanguage;
  }) => Promise<ActionResult<SafeUser>>;
  requestAccountDeletion: () => Promise<ActionResult>;

  // Search & Discovery (Public Projection)
  getPublicListings: () => PublicParkingProjection[];
  searchPublicListings: (filters: SearchFilters) => {
    results: Array<PublicParkingProjection & { windowAvailable: boolean }>;
    priceWarning: string | null;
  };
  fetchSearchResults: (
    filters: SearchFilters & { hideUnavailable?: boolean; page?: number; limit?: number }
  ) => Promise<{
    results: Array<PublicParkingProjection & { windowAvailable: boolean }>;
    total: number;
    page: number;
    totalPages: number;
    priceWarning: string | null;
  }>;
  getPublicListingById: (id: string) => PublicParkingProjection | null;
  fetchPublicListingById: (id: string) => Promise<PublicParkingProjection | null>;
  checkSlotAvailability: (
    parkingId: string,
    date: string,
    startTime: string,
    endTime: string
  ) => { available: boolean; remainingCapacity: number; reason?: string };
  fetchSlotAvailability: (
    parkingId: string,
    date: string,
    startTime: string,
    endTime: string
  ) => Promise<{ available: boolean; remainingCapacity: number; reason?: string }>;

  // Bookings (Visitor & Owner)
  requestBooking: (input: {
    parkingId: string;
    date: string;
    startTime: string;
    endTime: string;
    vehicleNumber: string;
    idempotencyKey: string;
    vehicleCategory?: VehicleCategory;
  }) => Promise<ActionResult<Booking>>;
  cancelBooking: (bookingId: string) => Promise<ActionResult<Booking>>;
  extendBooking: (bookingId: string, newEndTime: string) => Promise<ActionResult<Booking>>;
  payBooking: (bookingId: string) => Promise<ActionResult<PaymentRecord>>;
  createBookingReview: (
    bookingId: string,
    rating: number,
    comment: string
  ) => Promise<ActionResult<ParkingReview>>;
  decideBooking: (
    bookingId: string,
    decision: 'accepted' | 'rejected',
    reason?: string
  ) => Promise<ActionResult<Booking>>;
  checkInBooking: (bookingId: string, qrToken?: string) => Promise<ActionResult<Booking>>;
  checkOutBooking: (bookingId: string) => Promise<ActionResult<Booking>>;

  // Owner Listing Management
  createListing: (input: ListingPayload) => Promise<ActionResult<ParkingSpace>>;
  updateListing: (listingId: string, input: ListingPayload) => Promise<ActionResult<ParkingSpace>>;
  updateListingSchedule: (
    listingId: string,
    input: { availabilitySchedule: ListingAvailabilitySchedule; capacity?: number }
  ) => Promise<ActionResult<ParkingSpace>>;
  toggleListingAvailability: (listingId: string) => Promise<ActionResult<ParkingSpace>>;
  deleteListing: (listingId: string) => Promise<ActionResult>;

  // Admin Moderation & Oversight
  moderateListing: (
    listingId: string,
    decision: 'approved' | 'rejected',
    reason?: string
  ) => Promise<ActionResult<ParkingSpace>>;
  toggleSuspendListing: (listingId: string, reason: string) => Promise<ActionResult<ParkingSpace>>;
  updateListingCapacity: (
    listingId: string,
    capacity: number,
    reason: string
  ) => Promise<ActionResult<ParkingSpace>>;
  toggleSuspendUser: (userId: string, reason: string) => Promise<ActionResult<SafeUser>>;
  promoteUserToAdmin: (userId: string, reason: string) => Promise<ActionResult<SafeUser>>;
  adminOverrideBooking: (bookingId: string, reason: string) => Promise<ActionResult<Booking>>;
  resolveReport: (
    reportId: string,
    status: 'reviewed' | 'closed',
    note: string
  ) => Promise<ActionResult<AbuseReport>>;
  refreshAuditLogs: () => Promise<void>;

  // Support & Notifications
  submitAbuseReport: (
    targetType: 'listing' | 'user',
    targetId: string,
    reason: string
  ) => Promise<ActionResult<AbuseReport>>;
  submitSupportMessage: (input: {
    name: string;
    email: string;
    topic: SupportMessage['topic'];
    message: string;
  }) => Promise<ActionResult<SupportMessage>>;
  submitFeedback: (input: {
    category: FeedbackEntry['category'];
    rating: number;
    subject: string;
    message: string;
    bookingRef?: string;
  }) => Promise<ActionResult<FeedbackEntry>>;
  refreshEvents: () => Promise<void>;
  markNotificationsRead: () => Promise<void>;
  refreshData: () => Promise<void>;
}

const KumbhParkContext = createContext<KumbhParkContextValue | null>(null);

function toActionResult<T = undefined>(
  status: number,
  body: { success: boolean; message?: string; data?: T },
  fallbackMsg: string
): ActionResult<T> {
  return {
    ok: body.success,
    status,
    message: body.message || fallbackMsg,
    data: body.data,
  };
}

export const KumbhParkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<SafeUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);
  const [areas, setAreas] = useState<ManagedArea[]>([]);
  const [publicListings, setPublicListings] = useState<PublicParkingProjection[]>([]);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [listings, setListings] = useState<ParkingSpace[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [reports, setReports] = useState<AbuseReport[]>([]);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [events, setEvents] = useState<KumbhEvent[]>([]);

  const refreshPublic = useCallback(async () => {
    const [areasRes, listRes, evtRes] = await Promise.all([
      kumbhparkApi.listAreas(),
      kumbhparkApi.searchListings(new URLSearchParams({ limit: '20' })),
      kumbhparkApi.listEvents(),
    ]);
    if (areasRes.body.success && areasRes.body.data) {
      setAreas(areasRes.body.data.areas);
    }
    if (listRes.body.success && listRes.body.data) {
      setPublicListings(listRes.body.data.results);
    }
    if (evtRes.body.success && evtRes.body.data) {
      setEvents(evtRes.body.data.events);
    }
  }, []);

  const refreshRoleData = useCallback(async (user: SafeUser | null) => {
    if (!user) {
      setUsers([]);
      setListings([]);
      setBookings([]);
      setAuditLogs([]);
      setReports([]);
      setNotifications([]);
      return;
    }

    const notifPromise = kumbhparkApi.listNotifications();

    if (user.role === 'visitor') {
      const [bookRes, notifRes] = await Promise.all([kumbhparkApi.listMyBookings(), notifPromise]);
      if (bookRes.body.success && bookRes.body.data) {
        setBookings(bookRes.body.data.bookings);
      }
      if (notifRes.body.success && notifRes.body.data) {
        setNotifications(notifRes.body.data.notifications);
      }
      setUsers([]);
      setListings([]);
      setAuditLogs([]);
      setReports([]);
    } else if (user.role === 'owner') {
      const [listRes, bookRes, notifRes] = await Promise.all([
        kumbhparkApi.listOwnedListings(),
        kumbhparkApi.listOwnerBookings(),
        notifPromise,
      ]);
      if (listRes.body.success && listRes.body.data) {
        setListings(listRes.body.data.listings);
      }
      if (bookRes.body.success && bookRes.body.data) {
        setBookings(bookRes.body.data.bookings);
      }
      if (notifRes.body.success && notifRes.body.data) {
        setNotifications(notifRes.body.data.notifications);
      }
      setUsers([]);
      setAuditLogs([]);
      setReports([]);
    } else if (user.role === 'admin') {
      const [listRes, userRes, bookRes, repRes, auditRes, notifRes] = await Promise.all([
        kumbhparkApi.adminListings(),
        kumbhparkApi.adminUsers(),
        kumbhparkApi.adminBookings(),
        kumbhparkApi.adminReports(),
        kumbhparkApi.adminAuditLogs(),
        notifPromise,
      ]);
      if (listRes.body.success && listRes.body.data) setListings(listRes.body.data.listings);
      if (userRes.body.success && userRes.body.data) setUsers(userRes.body.data.users);
      if (bookRes.body.success && bookRes.body.data) setBookings(bookRes.body.data.bookings);
      if (repRes.body.success && repRes.body.data) setReports(repRes.body.data.reports);
      if (auditRes.body.success && auditRes.body.data) setAuditLogs(auditRes.body.data.auditLogs);
      if (notifRes.body.success && notifRes.body.data) {
        setNotifications(notifRes.body.data.notifications);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await refreshPublic();
        const meRes = await kumbhparkApi.getMe();
        if (!active) return;
        if (meRes.status === 401 && meRes.body.code === 'SESSION_EXPIRED') {
          setSessionExpiredNotice(
            meRes.body.message || 'Your session expired due to inactivity. Please sign in again.'
          );
          setCurrentUser(null);
        } else if (meRes.body.success && meRes.body.data) {
          setCurrentUser(meRes.body.data.user);
          await refreshRoleData(meRes.body.data.user);
        }
      } catch {
        // backend unavailable
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshPublic, refreshRoleData]);

  const register: KumbhParkContextValue['register'] = async (input) => {
    const { status, body } = await kumbhparkApi.register(input);
    if (body.success && body.data?.user) {
      setCurrentUser(body.data.user);
      setSessionExpiredNotice(null);
      await refreshRoleData(body.data.user);
      return {
        ok: true,
        status,
        message: body.message || 'Account created successfully.',
        data: body.data.user,
      };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Registration failed.');
  };

  const login: KumbhParkContextValue['login'] = async (email, password) => {
    const { status, body } = await kumbhparkApi.login(email, password);
    if (body.success && body.data?.user) {
      setCurrentUser(body.data.user);
      setSessionExpiredNotice(null);
      await refreshRoleData(body.data.user);
      return {
        ok: true,
        status,
        message: body.message || 'Signed in.',
        data: body.data.user,
      };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Sign in failed.');
  };

  const quickSwitchDemoUser: KumbhParkContextValue['quickSwitchDemoUser'] = async (role) => {
    const { body } = await kumbhparkApi.demoLogin(role);
    if (body.success && body.data?.user) {
      setCurrentUser(body.data.user);
      setSessionExpiredNotice(null);
      await refreshRoleData(body.data.user);
      return body.data.user;
    }
    return null;
  };

  const logout = async () => {
    await kumbhparkApi.logout();
    setCurrentUser(null);
    await refreshRoleData(null);
  };

  const logoutAll: KumbhParkContextValue['logoutAll'] = async () => {
    const { status, body } = await kumbhparkApi.logoutAll();
    if (body.success) {
      setCurrentUser(null);
      await refreshRoleData(null);
    }
    return toActionResult(status, { success: body.success, message: body.message }, 'Signed out from all devices.');
  };

  const requestPasswordReset: KumbhParkContextValue['requestPasswordReset'] = async (email) => {
    const { status, body } = await kumbhparkApi.requestPasswordReset(email);
    return toActionResult(status, { success: body.success, message: body.message }, 'Password reset requested.');
  };

  const confirmPasswordReset: KumbhParkContextValue['confirmPasswordReset'] = async (
    token,
    newPassword
  ) => {
    const { status, body } = await kumbhparkApi.confirmPasswordReset(token, newPassword);
    return toActionResult(status, { success: body.success, message: body.message }, 'Password reset failed.');
  };

  const updateProfile: KumbhParkContextValue['updateProfile'] = async (input) => {
    const { status, body } = await kumbhparkApi.updateProfile(input);
    if (body.success && body.data?.user) {
      setCurrentUser(body.data.user);
      return {
        ok: true,
        status,
        message: body.message || 'Profile updated.',
        data: body.data.user,
      };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Update failed.');
  };

  const requestAccountDeletion: KumbhParkContextValue['requestAccountDeletion'] = async () => {
    const { status, body } = await kumbhparkApi.deleteAccount();
    if (body.success) {
      setCurrentUser(null);
      await refreshRoleData(null);
      await refreshPublic();
    }
    return toActionResult(status, { success: body.success, message: body.message }, 'Account deleted.');
  };

  const getPublicListings = useCallback(() => publicListings, [publicListings]);

  const checkSlotAvailability = useCallback(
    (parkingId: string, date: string, startTime: string, endTime: string) => {
      const space = publicListings.find((s) => s.id === parkingId);
      if (!space) return { available: false, remainingCapacity: 0, reason: 'Listing is unavailable.' };
      if (!date || !startTime || !endTime) {
        return { available: true, remainingCapacity: space.capacity };
      }
      const s = toMinutes(startTime);
      const e = toMinutes(endTime);
      if (Number.isNaN(s) || Number.isNaN(e) || e <= s) {
        return { available: false, remainingCapacity: 0, reason: 'End time must be after start time.' };
      }
      return { available: true, remainingCapacity: space.capacity };
    },
    [publicListings]
  );

  const fetchSlotAvailability: KumbhParkContextValue['fetchSlotAvailability'] = useCallback(
    async (parkingId, date, startTime, endTime) => {
      const params = new URLSearchParams();
      if (date) params.set('date', date);
      if (startTime) params.set('startTime', startTime);
      if (endTime) params.set('endTime', endTime);
      const { body } = await kumbhparkApi.checkAvailability(parkingId, params);
      if (body.success && body.data) return body.data;
      return { available: false, remainingCapacity: 0, reason: body.message };
    },
    []
  );

  const searchPublicListings = useCallback(
    (filters: SearchFilters) => {
      const areaQuery = (filters.area || '').trim().toLowerCase();
      const vehicle = filters.vehicle || 'all';
      let maxPrice: number | null = null;
      let priceWarning: string | null = null;

      if (filters.maxPrice && filters.maxPrice.trim() !== '') {
        const parsed = Number(filters.maxPrice.trim());
        if (Number.isNaN(parsed) || parsed <= 0) {
          priceWarning = 'Invalid max price ignored. Showing all prices.';
        } else {
          maxPrice = parsed;
        }
      }

      const filtered = publicListings
        .filter((item) => {
          const matchArea =
            !areaQuery ||
            item.area.toLowerCase().includes(areaQuery) ||
            item.title.toLowerCase().includes(areaQuery) ||
            item.landmarkNote.toLowerCase().includes(areaQuery);
          const matchVehicle =
            vehicle === 'all' || item.vehicleType === 'both' || item.vehicleType === vehicle;
          const matchPrice = maxPrice === null || item.pricePerHour <= maxPrice;
          return matchArea && matchVehicle && matchPrice;
        })
        .map((item) => ({ ...item, windowAvailable: true }));

      const sortBy = filters.sort || 'price';
      filtered.sort((a, b) =>
        sortBy === 'newest'
          ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          : a.pricePerHour - b.pricePerHour
      );

      return { results: filtered, priceWarning };
    },
    [publicListings]
  );

  const fetchSearchResults: KumbhParkContextValue['fetchSearchResults'] = useCallback(
    async (filters) => {
      const params = new URLSearchParams();
      if (filters.area) params.set('area', filters.area);
      if (filters.vehicle) params.set('vehicle', filters.vehicle);
      if (filters.minPrice) params.set('minPrice', filters.minPrice);
      if (filters.maxPrice) params.set('maxPrice', filters.maxPrice);
      if (filters.facilities && filters.facilities.length > 0) {
        params.set('facilities', filters.facilities.join(','));
      }
      if (filters.verifiedOnly) params.set('verifiedOnly', 'true');
      if (filters.sort) params.set('sort', filters.sort);
      if (filters.date) params.set('date', filters.date);
      if (filters.startTime) params.set('startTime', filters.startTime);
      if (filters.endTime) params.set('endTime', filters.endTime);
      if (filters.hideUnavailable) params.set('hideUnavailable', 'true');
      if (filters.page) params.set('page', String(filters.page));
      if (filters.limit) params.set('limit', String(filters.limit));
      const { body } = await kumbhparkApi.searchListings(params);
      if (body.success && body.data) return body.data;
      return { results: [], total: 0, page: 1, totalPages: 1, priceWarning: null };
    },
    []
  );

  const getPublicListingById = useCallback(
    (id: string) => publicListings.find((s) => s.id === id) || null,
    [publicListings]
  );

  const fetchPublicListingById = useCallback(async (id: string) => {
    const { body } = await kumbhparkApi.getListing(id);
    return body.success && body.data ? body.data.listing : null;
  }, []);

  const requestBooking: KumbhParkContextValue['requestBooking'] = async (input) => {
    const { status, body } = await kumbhparkApi.requestBooking(input);
    if (body.success && body.data?.booking) {
      await refreshRoleData(currentUser);
      return { ok: true, status, message: body.message || 'Booking requested.', data: body.data.booking };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Booking request failed.');
  };

  const cancelBooking: KumbhParkContextValue['cancelBooking'] = async (bookingId) => {
    const { status, body } = await kumbhparkApi.cancelBooking(bookingId);
    if (body.success && body.data?.booking) {
      await refreshRoleData(currentUser);
      return { ok: true, status, message: body.message || 'Booking cancelled.', data: body.data.booking };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Cancel failed.');
  };

  const extendBooking: KumbhParkContextValue['extendBooking'] = async (bookingId, newEndTime) => {
    const { status, body } = await kumbhparkApi.extendBooking(bookingId, newEndTime);
    if (body.success && body.data?.booking) {
      await refreshRoleData(currentUser);
      return { ok: true, status, message: body.message || 'Booking extended.', data: body.data.booking };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Extension failed.');
  };

  const payBooking: KumbhParkContextValue['payBooking'] = async (bookingId) => {
    const orderRes = await kumbhparkApi.createPaymentOrder(bookingId);
    if (!orderRes.body.success || !orderRes.body.data) {
      return toActionResult(
        orderRes.status,
        { success: false, message: orderRes.body.message },
        'Unable to create payment order.'
      );
    }
    const { payment, gatewayMode } = orderRes.body.data;
    if (gatewayMode === 'razorpay') {
      return {
        ok: false,
        status: 400,
        message: 'Razorpay live checkout window is required for live gateway orders.',
      };
    }
    const verifyRes = await kumbhparkApi.verifyPayment({
      bookingId,
      orderId: payment.providerOrderId,
      paymentId: `pay_sandbox_${Date.now()}`,
    });
    if (verifyRes.body.success && verifyRes.body.data?.payment) {
      await refreshRoleData(currentUser);
      return {
        ok: true,
        status: verifyRes.status,
        message: verifyRes.body.message || 'Payment confirmed.',
        data: verifyRes.body.data.payment,
      };
    }
    return toActionResult(
      verifyRes.status,
      { success: false, message: verifyRes.body.message },
      'Payment verification failed.'
    );
  };

  const createBookingReview: KumbhParkContextValue['createBookingReview'] = async (
    bookingId,
    rating,
    comment
  ) => {
    const { status, body } = await kumbhparkApi.createBookingReview(bookingId, { rating, comment });
    if (body.success && body.data?.review) {
      return {
        ok: true,
        status,
        message: body.message || 'Review submitted.',
        data: body.data.review,
      };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Could not submit review.');
  };

  const decideBooking: KumbhParkContextValue['decideBooking'] = async (
    bookingId,
    decision,
    reason
  ) => {
    const { status, body } = await kumbhparkApi.decideBooking(bookingId, decision, reason);
    if (body.success && body.data?.booking) {
      await refreshRoleData(currentUser);
      return { ok: true, status, message: body.message || `Booking ${decision}.`, data: body.data.booking };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Decision failed.');
  };

  const checkInBooking: KumbhParkContextValue['checkInBooking'] = async (bookingId, qrToken) => {
    const { status, body } = await kumbhparkApi.checkInBooking(bookingId, qrToken);
    if (body.success && body.data?.booking) {
      await refreshRoleData(currentUser);
      return { ok: true, status, message: body.message || 'Checked in.', data: body.data.booking };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Check-in failed.');
  };

  const checkOutBooking: KumbhParkContextValue['checkOutBooking'] = async (bookingId) => {
    const { status, body } = await kumbhparkApi.checkOutBooking(bookingId);
    if (body.success && body.data?.booking) {
      await refreshRoleData(currentUser);
      return { ok: true, status, message: body.message || 'Checked out.', data: body.data.booking };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Check-out failed.');
  };

  const updateListingSchedule: KumbhParkContextValue['updateListingSchedule'] = async (
    listingId,
    input
  ) => {
    const { status, body } = await kumbhparkApi.updateListingSchedule(listingId, input);
    if (body.success && body.data?.listing) {
      await refreshRoleData(currentUser);
      return { ok: true, status, message: body.message || 'Schedule updated.', data: body.data.listing };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Schedule update failed.');
  };

  const createListing: KumbhParkContextValue['createListing'] = async (input) => {
    const { status, body } = await kumbhparkApi.createListing(input);
    if (body.success && body.data?.listing) {
      await Promise.all([refreshRoleData(currentUser), refreshPublic()]);
      return { ok: true, status, message: body.message || 'Listing created.', data: body.data.listing };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Failed to create listing.');
  };

  const updateListing: KumbhParkContextValue['updateListing'] = async (listingId, input) => {
    const { status, body } = await kumbhparkApi.updateListing(listingId, input);
    if (body.success && body.data?.listing) {
      await Promise.all([refreshRoleData(currentUser), refreshPublic()]);
      return { ok: true, status, message: body.message || 'Listing updated.', data: body.data.listing };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Failed to update listing.');
  };

  const toggleListingAvailability: KumbhParkContextValue['toggleListingAvailability'] = async (
    listingId
  ) => {
    const { status, body } = await kumbhparkApi.toggleListingAvailability(listingId);
    if (body.success && body.data?.listing) {
      await Promise.all([refreshRoleData(currentUser), refreshPublic()]);
      return { ok: true, status, message: body.message || 'Availability updated.', data: body.data.listing };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Failed to toggle availability.');
  };

  const deleteListing: KumbhParkContextValue['deleteListing'] = async (listingId) => {
    const { status, body } = await kumbhparkApi.deleteListing(listingId);
    if (body.success) {
      await Promise.all([refreshRoleData(currentUser), refreshPublic()]);
    }
    return toActionResult(status, { success: body.success, message: body.message }, 'Failed to remove listing.');
  };

  const moderateListing: KumbhParkContextValue['moderateListing'] = async (
    listingId,
    decision,
    reason
  ) => {
    const { status, body } = await kumbhparkApi.adminModerateListing(listingId, decision, reason);
    if (body.success && body.data?.listing) {
      await Promise.all([refreshRoleData(currentUser), refreshPublic()]);
      return { ok: true, status, message: body.message || `Listing ${decision}.`, data: body.data.listing };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Moderation failed.');
  };

  const toggleSuspendListing: KumbhParkContextValue['toggleSuspendListing'] = async (
    listingId,
    reason
  ) => {
    const { status, body } = await kumbhparkApi.adminSuspendListing(listingId, reason);
    if (body.success && body.data?.listing) {
      await Promise.all([refreshRoleData(currentUser), refreshPublic()]);
      return { ok: true, status, message: body.message || 'Listing updated.', data: body.data.listing };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Action failed.');
  };

  const updateListingCapacity: KumbhParkContextValue['updateListingCapacity'] = async (
    listingId,
    capacity,
    reason
  ) => {
    const { status, body } = await kumbhparkApi.adminUpdateListingCapacity(
      listingId,
      capacity,
      reason
    );
    if (body.success && body.data?.listing) {
      await Promise.all([refreshRoleData(currentUser), refreshPublic()]);
      return { ok: true, status, message: body.message || 'Capacity updated.', data: body.data.listing };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Capacity update failed.');
  };

  const toggleSuspendUser: KumbhParkContextValue['toggleSuspendUser'] = async (userId, reason) => {
    const { status, body } = await kumbhparkApi.adminSuspendUser(userId, reason);
    if (body.success && body.data?.user) {
      await Promise.all([refreshRoleData(currentUser), refreshPublic()]);
      return { ok: true, status, message: body.message || 'User updated.', data: body.data.user };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Action failed.');
  };

  const promoteUserToAdmin: KumbhParkContextValue['promoteUserToAdmin'] = async (
    userId,
    reason
  ) => {
    const { status, body } = await kumbhparkApi.adminPromoteUser(userId, reason);
    if (body.success && body.data?.user) {
      await refreshRoleData(currentUser);
      return { ok: true, status, message: body.message || 'User promoted.', data: body.data.user };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Action failed.');
  };

  const adminOverrideBooking: KumbhParkContextValue['adminOverrideBooking'] = async (
    bookingId,
    reason
  ) => {
    const { status, body } = await kumbhparkApi.adminOverrideBooking(bookingId, reason);
    if (body.success && body.data?.booking) {
      await refreshRoleData(currentUser);
      return { ok: true, status, message: body.message || 'Booking cancelled.', data: body.data.booking };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Override failed.');
  };

  const resolveReport: KumbhParkContextValue['resolveReport'] = async (
    reportId,
    statusVal,
    note
  ) => {
    const { status, body } = await kumbhparkApi.adminResolveReport(reportId, statusVal, note);
    if (body.success && body.data?.report) {
      await refreshRoleData(currentUser);
      return { ok: true, status, message: body.message || 'Report updated.', data: body.data.report };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Resolve failed.');
  };

  const refreshAuditLogs = async () => {
    const res = await kumbhparkApi.adminAuditLogs();
    if (res.body.success && res.body.data) {
      setAuditLogs(res.body.data.auditLogs);
    }
  };

  const submitAbuseReport: KumbhParkContextValue['submitAbuseReport'] = async (
    targetType,
    targetId,
    reason
  ) => {
    const { status, body } = await kumbhparkApi.submitReport(targetType, targetId, reason);
    if (body.success && body.data?.report) {
      if (currentUser?.role === 'admin') {
        await refreshRoleData(currentUser);
      }
      return { ok: true, status, message: body.message || 'Report submitted.', data: body.data.report };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Report failed.');
  };

  const submitSupportMessage: KumbhParkContextValue['submitSupportMessage'] = async (input) => {
    const { status, body } = await kumbhparkApi.submitSupportMessage(input);
    if (body.success && body.data?.supportMessage) {
      return {
        ok: true,
        status,
        message: body.message || 'Support request recorded.',
        data: body.data.supportMessage,
      };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Could not send message.');
  };

  const submitFeedback: KumbhParkContextValue['submitFeedback'] = async (input) => {
    const { status, body } = await kumbhparkApi.submitFeedback(input);
    if (body.success && body.data?.feedback) {
      return {
        ok: true,
        status,
        message: body.message || 'Thank you for your feedback.',
        data: body.data.feedback,
      };
    }
    return toActionResult(status, { success: false, message: body.message }, 'Could not submit feedback.');
  };

  const refreshEvents = async () => {
    const res = await kumbhparkApi.listEvents();
    if (res.body.success && res.body.data) {
      setEvents(res.body.data.events);
    }
  };

  const markNotificationsRead = async () => {
    await kumbhparkApi.markNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const refreshData = async () => {
    await Promise.all([refreshPublic(), refreshRoleData(currentUser)]);
  };

  return (
    <KumbhParkContext.Provider
      value={{
        currentUser,
        loading,
        sessionExpiredNotice,
        clearSessionExpiredNotice: () => setSessionExpiredNotice(null),
        areas,
        users,
        listings,
        publicListings,
        bookings,
        auditLogs,
        reports,
        notifications,
        events,
        register,
        login,
        quickSwitchDemoUser,
        logout,
        logoutAll,
        requestPasswordReset,
        confirmPasswordReset,
        updateProfile,
        requestAccountDeletion,
        getPublicListings,
        searchPublicListings,
        fetchSearchResults,
        getPublicListingById,
        fetchPublicListingById,
        checkSlotAvailability,
        fetchSlotAvailability,
        requestBooking,
        cancelBooking,
        extendBooking,
        payBooking,
        createBookingReview,
        decideBooking,
        checkInBooking,
        checkOutBooking,
        createListing,
        updateListing,
        updateListingSchedule,
        toggleListingAvailability,
        deleteListing,
        moderateListing,
        toggleSuspendListing,
        updateListingCapacity,
        toggleSuspendUser,
        promoteUserToAdmin,
        adminOverrideBooking,
        resolveReport,
        refreshAuditLogs,
        submitAbuseReport,
        submitSupportMessage,
        submitFeedback,
        refreshEvents,
        markNotificationsRead,
        refreshData,
      }}
    >
      {children}
    </KumbhParkContext.Provider>
  );
};

export function useKumbhPark() {
  const ctx = useContext(KumbhParkContext);
  if (!ctx) throw new Error('useKumbhPark must be used within KumbhParkProvider');
  return ctx;
}
