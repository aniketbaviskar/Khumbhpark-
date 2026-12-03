import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  AbuseReport,
  ActionResult,
  AuditLogEntry,
  Booking,
  InAppNotification,
  LoginAttemptRecord,
  ManagedArea,
  ParkingPhoto,
  ParkingSpace,
  PublicParkingProjection,
  User,
  UserRole,
  VehicleType,
} from '../types';
import {
  INITIAL_AREAS,
  INITIAL_AUDIT_LOGS,
  INITIAL_BOOKINGS,
  INITIAL_LISTINGS,
  INITIAL_NOTIFICATIONS,
  INITIAL_REPORTS,
  INITIAL_USERS,
  TENANT_ID,
  hashPassword,
} from '../data/seed';
import {
  computeHoursBetween,
  formatHostPublicName,
  isFutureBookingDate,
  isFutureSlotIST,
  isValidEmail,
  isValidIndianPhone,
  toMinutes,
} from '../utils/formatters';

const STORAGE_KEY = 'kumbhpark_state_v1';

interface PersistedState {
  users: User[];
  listings: ParkingSpace[];
  bookings: Booking[];
  auditLogs: AuditLogEntry[];
  reports: AbuseReport[];
  notifications: InAppNotification[];
  areas: ManagedArea[];
  currentUserId: string | null;
  lastActivityAt: number;
  loginAttempts: Record<string, LoginAttemptRecord>;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.listings)) {
        return parsed;
      }
    }
  } catch {
    // fall back to seed
  }
  return {
    users: INITIAL_USERS,
    listings: INITIAL_LISTINGS,
    bookings: INITIAL_BOOKINGS,
    auditLogs: INITIAL_AUDIT_LOGS,
    reports: INITIAL_REPORTS,
    notifications: INITIAL_NOTIFICATIONS,
    areas: INITIAL_AREAS,
    currentUserId: null,
    lastActivityAt: Date.now(),
    loginAttempts: {},
  };
}

interface SearchFilters {
  area?: string;
  vehicle?: 'all' | 'car' | 'bike';
  maxPrice?: string;
  sort?: 'price' | 'newest';
  date?: string;
  startTime?: string;
  endTime?: string;
}

interface KumbhParkContextValue {
  currentUser: User | null;
  sessionExpiredNotice: string | null;
  clearSessionExpiredNotice: () => void;
  csrfToken: string;
  areas: ManagedArea[];
  users: User[];
  listings: ParkingSpace[];
  bookings: Booking[];
  auditLogs: AuditLogEntry[];
  reports: AbuseReport[];
  notifications: InAppNotification[];

  // Auth & Profile
  register: (input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: 'visitor' | 'owner';
  }) => ActionResult<User>;
  login: (email: string, password: string) => ActionResult<User>;
  quickSwitchDemoUser: (role: UserRole) => User | null;
  logout: () => void;
  requestPasswordReset: (email: string) => ActionResult;
  updateProfile: (input: { name: string; phone: string; defaultVehicleNumber?: string }) => ActionResult<User>;
  requestAccountDeletion: () => ActionResult;
  simulateSessionTimeout: () => void;

  // Search & Discovery (Public Projection)
  getPublicListings: () => PublicParkingProjection[];
  searchPublicListings: (filters: SearchFilters) => {
    results: Array<PublicParkingProjection & { windowAvailable: boolean }>;
    priceWarning: string | null;
  };
  getPublicListingById: (id: string) => PublicParkingProjection | null;
  checkSlotAvailability: (
    parkingId: string,
    date: string,
    startTime: string,
    endTime: string
  ) => { available: boolean; remainingCapacity: number; reason?: string };

  // Bookings (Visitor & Owner)
  requestBooking: (input: {
    parkingId: string;
    date: string;
    startTime: string;
    endTime: string;
    vehicleNumber: string;
    idempotencyKey: string;
  }) => ActionResult<Booking>;
  cancelBooking: (bookingId: string) => ActionResult<Booking>;
  decideBooking: (bookingId: string, decision: 'accepted' | 'rejected', reason?: string) => ActionResult<Booking>;

  // Owner Listing Management
  createListing: (input: {
    title: string;
    area: string;
    landmarkNote: string;
    description: string;
    vehicleType: VehicleType;
    pricePerHour: number;
    capacity: number;
    approxCoords?: { lat: number; lng: number };
    photos?: ParkingPhoto[];
  }) => ActionResult<ParkingSpace>;
  updateListing: (
    listingId: string,
    input: {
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
  ) => ActionResult<ParkingSpace>;
  toggleListingAvailability: (listingId: string) => ActionResult<ParkingSpace>;
  deleteListing: (listingId: string) => ActionResult;

  // Admin Moderation & Oversight
  moderateListing: (listingId: string, decision: 'approved' | 'rejected', reason?: string) => ActionResult<ParkingSpace>;
  toggleSuspendListing: (listingId: string, reason: string) => ActionResult<ParkingSpace>;
  toggleSuspendUser: (userId: string, reason: string) => ActionResult<User>;
  promoteUserToAdmin: (userId: string, reason: string) => ActionResult<User>;
  adminOverrideBooking: (bookingId: string, reason: string) => ActionResult<Booking>;
  resolveReport: (reportId: string, status: 'reviewed' | 'closed', note: string) => ActionResult<AbuseReport>;
  logAdminExport: (scope: string) => void;

  // Support & Notifications
  submitAbuseReport: (targetType: 'listing' | 'user', targetId: string, reason: string) => ActionResult<AbuseReport>;
  markNotificationsRead: () => void;
  resetDemoData: () => void;
}

const KumbhParkContext = createContext<KumbhParkContextValue | null>(null);

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes idle timeout (FR-AUTH-06)
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_LOCK_MS = 15 * 60 * 1000; // 15 minutes

export const KumbhParkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);
  const [csrfToken] = useState<string>(() => `csrf_${Math.random().toString(36).slice(2, 14)}`);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const currentUser = useMemo(() => {
    if (!state.currentUserId) return null;
    const found = state.users.find((u) => u.id === state.currentUserId);
    if (!found || found.status !== 'active') return null;
    return found;
  }, [state.currentUserId, state.users]);

  // Idle timeout watcher (FR-AUTH-06)
  useEffect(() => {
    const checkIdle = () => {
      if (state.currentUserId && Date.now() - state.lastActivityAt > IDLE_TIMEOUT_MS) {
        setState((prev) => ({ ...prev, currentUserId: null }));
        setSessionExpiredNotice('Your session expired due to inactivity. Please sign in again.');
      }
    };
    const interval = setInterval(checkIdle, 30000);
    return () => clearInterval(interval);
  }, [state.currentUserId, state.lastActivityAt]);

  const touchActivity = useCallback(() => {
    setState((prev) => (prev.currentUserId ? { ...prev, lastActivityAt: Date.now() } : prev));
  }, []);

  useEffect(() => {
    const events = ['click', 'keydown'];
    const handler = () => touchActivity();
    events.forEach((ev) => window.addEventListener(ev, handler, { passive: true }));
    return () => events.forEach((ev) => window.removeEventListener(ev, handler));
  }, [touchActivity]);

  const appendAudit = (
    draft: PersistedState,
    entry: Omit<AuditLogEntry, 'id' | 'tenantId' | 'timestamp'>
  ): AuditLogEntry => {
    const full: AuditLogEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tenantId: TENANT_ID,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    draft.auditLogs = [full, ...draft.auditLogs];
    return full;
  };

  const pushNotification = (
    draft: PersistedState,
    userId: string,
    title: string,
    message: string,
    variant: InAppNotification['variant']
  ) => {
    const notif: InAppNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId,
      title,
      message,
      variant,
      read: false,
      createdAt: new Date().toISOString(),
    };
    draft.notifications = [notif, ...draft.notifications];
  };

  const projectListing = useCallback(
    (space: ParkingSpace, allUsers: User[]): PublicParkingProjection => {
      const owner = allUsers.find((u) => u.id === space.ownerId);
      return {
        id: space.id,
        title: space.title,
        area: space.area,
        landmarkNote: space.landmarkNote,
        description: space.description,
        vehicleType: space.vehicleType,
        pricePerHour: space.pricePerHour,
        capacity: space.capacity,
        hostDisplayName: formatHostPublicName(owner?.name ?? 'Local Host'),
        approxCoords: space.approxCoords,
        photos: space.photos,
        createdAt: space.createdAt,
      };
    },
    []
  );

  // FR-SRCH-01: Only approved, available, and not suspended listings (and active owner)
  const getPublicListings = useCallback((): PublicParkingProjection[] => {
    return state.listings
      .filter((s) => {
        const owner = state.users.find((u) => u.id === s.ownerId);
        return (
          s.status === 'approved' &&
          s.available &&
          !s.suspendedByAdmin &&
          owner?.status === 'active'
        );
      })
      .map((s) => projectListing(s, state.users));
  }, [state.listings, state.users, projectListing]);

  const checkSlotAvailability = useCallback(
    (parkingId: string, date: string, startTime: string, endTime: string) => {
      const space = state.listings.find((s) => s.id === parkingId);
      if (!space || space.status !== 'approved' || !space.available || space.suspendedByAdmin) {
        return { available: false, remainingCapacity: 0, reason: 'Listing is unavailable.' };
      }
      if (!date || !startTime || !endTime) {
        return { available: true, remainingCapacity: space.capacity };
      }
      const reqStart = toMinutes(startTime);
      const reqEnd = toMinutes(endTime);
      if (Number.isNaN(reqStart) || Number.isNaN(reqEnd) || reqEnd <= reqStart) {
        return { available: false, remainingCapacity: 0, reason: 'End time must be after start time.' };
      }

      // FR-BOOK-02 & FR-BOOK-03: Check overlapping pending or accepted bookings
      // Adjacent slots (end === start) are allowed: start < existingEnd && end > existingStart
      const overlapping = state.bookings.filter((b) => {
        if (b.parkingId !== parkingId || b.date !== date) return false;
        if (b.status !== 'pending' && b.status !== 'accepted') return false;
        const bStart = toMinutes(b.startTime);
        const bEnd = toMinutes(b.endTime);
        return reqStart < bEnd && reqEnd > bStart;
      });

      const remaining = Math.max(0, space.capacity - overlapping.length);
      return {
        available: overlapping.length < space.capacity,
        remainingCapacity: remaining,
        reason:
          overlapping.length >= space.capacity
            ? `All ${space.capacity} slot(s) are already booked or held during this window. Try an adjacent time slot.`
            : undefined,
      };
    },
    [state.listings, state.bookings]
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

      const publicSpaces = getPublicListings();
      const filtered = publicSpaces
        .filter((item) => {
          const matchArea =
            !areaQuery ||
            item.area.toLowerCase().includes(areaQuery) ||
            item.title.toLowerCase().includes(areaQuery) ||
            item.landmarkNote.toLowerCase().includes(areaQuery);

          const matchVehicle =
            vehicle === 'all' ||
            item.vehicleType === 'both' ||
            item.vehicleType === vehicle;

          const matchPrice = maxPrice === null || item.pricePerHour <= maxPrice;

          return matchArea && matchVehicle && matchPrice;
        })
        .map((item) => {
          let windowAvailable = true;
          if (filters.date && filters.startTime && filters.endTime) {
            windowAvailable = checkSlotAvailability(
              item.id,
              filters.date,
              filters.startTime,
              filters.endTime
            ).available;
          }
          return { ...item, windowAvailable };
        });

      const sortBy = filters.sort || 'price';
      filtered.sort((a, b) => {
        if (sortBy === 'newest') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        return a.pricePerHour - b.pricePerHour;
      });

      return { results: filtered, priceWarning };
    },
    [getPublicListings, checkSlotAvailability]
  );

  const getPublicListingById = useCallback(
    (id: string): PublicParkingProjection | null => {
      const space = state.listings.find((s) => s.id === id);
      if (!space) return null;
      const owner = state.users.find((u) => u.id === space.ownerId);
      const isPublic =
        space.status === 'approved' &&
        space.available &&
        !space.suspendedByAdmin &&
        owner?.status === 'active';
      // FR-SRCH-06: Non-approved or missing listing returns 404 publicly
      if (!isPublic) return null;
      return projectListing(space, state.users);
    },
    [state.listings, state.users, projectListing]
  );

  const register: KumbhParkContextValue['register'] = (input) => {
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    const phone = input.phone.replace(/[\s-]/g, '');

    if (!name || !email || !phone || !input.password) {
      return { ok: false, status: 422, message: 'All fields are required.' };
    }
    if (input.role !== 'visitor' && input.role !== 'owner') {
      return { ok: false, status: 403, message: 'Invalid role selection. Admin accounts cannot be self-registered.' };
    }
    if (!isValidEmail(email)) {
      return { ok: false, status: 422, message: 'Please enter a valid email address.' };
    }
    if (!isValidIndianPhone(phone)) {
      return { ok: false, status: 422, message: 'Phone number must be exactly 10 digits (Indian mobile format).' };
    }
    if (input.password.length < 8) {
      return { ok: false, status: 422, message: 'Password must be at least 8 characters long.' };
    }

    const exists = state.users.some((u) => u.email.toLowerCase() === email && u.status !== 'deleted');
    if (exists) {
      return { ok: false, status: 409, message: 'This email is already registered.' };
    }

    const newUser: User = {
      id: `user-${Date.now()}`,
      tenantId: TENANT_ID,
      name,
      email,
      phone,
      passwordHash: hashPassword(input.password),
      role: input.role,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      const next = { ...prev };
      next.users = [...prev.users, newUser];
      next.currentUserId = newUser.id;
      next.lastActivityAt = Date.now();
      appendAudit(next, {
        actorId: newUser.id,
        actorName: newUser.name,
        actorRole: newUser.role,
        action: 'user.registered',
        targetType: 'user',
        targetId: newUser.id,
        targetLabel: `${newUser.name} (${newUser.role})`,
      });
      return next;
    });

    setSessionExpiredNotice(null);
    return { ok: true, status: 201, message: 'Account created successfully.', data: newUser };
  };

  const login: KumbhParkContextValue['login'] = (rawEmail, password) => {
    const email = rawEmail.trim().toLowerCase();
    const now = Date.now();

    if (!email || !password) {
      return { ok: false, status: 422, message: 'Email and password are required.' };
    }

    const record = state.loginAttempts[email] || { failures: [] };
    if (record.lockedUntil && record.lockedUntil > now) {
      const minsLeft = Math.ceil((record.lockedUntil - now) / 60000);
      return {
        ok: false,
        status: 429,
        message: `Too many failed login attempts. Try again in ${minsLeft} minute(s).`,
      };
    }

    const user = state.users.find((u) => u.email.toLowerCase() === email && u.status !== 'deleted');
    const valid = user && user.passwordHash === hashPassword(password);

    if (!valid || !user) {
      const recentFailures = [...record.failures.filter((t) => now - t < RATE_LIMIT_WINDOW_MS), now];
      const shouldLock = recentFailures.length >= 5;
      const lockedUntil = shouldLock ? now + RATE_LIMIT_LOCK_MS : undefined;

      setState((prev) => {
        const next = {
          ...prev,
          loginAttempts: {
            ...prev.loginAttempts,
            [email]: { failures: recentFailures, lockedUntil },
          },
        };
        if (shouldLock) {
          appendAudit(next, {
            actorId: user?.id || 'anonymous',
            actorName: email,
            actorRole: 'guest',
            action: 'auth.rate_limited',
            targetType: 'user',
            targetId: user?.id || email,
            targetLabel: email,
            reason: '5 failed login attempts within 10 minutes; locked for 15 minutes.',
          });
        }
        return next;
      });

      if (shouldLock) {
        return {
          ok: false,
          status: 429,
          message: 'Too many failed attempts. Account login locked for 15 minutes.',
        };
      }

      // FR-AUTH-03: generic error that does not reveal which field was wrong
      return { ok: false, status: 401, message: 'Invalid email or password.' };
    }

    if (user.status === 'suspended') {
      return {
        ok: false,
        status: 403,
        message: 'This account has been suspended by an administrator. Contact support@kumbhpark.in.',
      };
    }

    setState((prev) => {
      const next = {
        ...prev,
        currentUserId: user.id,
        lastActivityAt: Date.now(),
        loginAttempts: {
          ...prev.loginAttempts,
          [email]: { failures: [] },
        },
      };
      appendAudit(next, {
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.login_success',
        targetType: 'user',
        targetId: user.id,
        targetLabel: user.name,
      });
      return next;
    });

    setSessionExpiredNotice(null);
    return { ok: true, status: 200, message: 'Signed in.', data: user };
  };

  const quickSwitchDemoUser = (role: UserRole): User | null => {
    const target = state.users.find((u) => u.role === role && u.status === 'active');
    if (!target) return null;
    setState((prev) => ({
      ...prev,
      currentUserId: target.id,
      lastActivityAt: Date.now(),
    }));
    setSessionExpiredNotice(null);
    return target;
  };

  const logout = () => {
    setState((prev) => {
      const actor = prev.users.find((u) => u.id === prev.currentUserId);
      const next = { ...prev, currentUserId: null };
      if (actor) {
        appendAudit(next, {
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'auth.logout',
          targetType: 'user',
          targetId: actor.id,
          targetLabel: actor.name,
        });
      }
      return next;
    });
  };

  const simulateSessionTimeout = () => {
    setState((prev) => ({ ...prev, currentUserId: null }));
    setSessionExpiredNotice('Your session expired after inactivity. Sign in to resume where you left off.');
  };

  const requestPasswordReset: KumbhParkContextValue['requestPasswordReset'] = (email) => {
    if (!isValidEmail(email)) {
      return { ok: false, status: 422, message: 'Please enter a valid email address.' };
    }
    // FR-AUTH-08: identical response for known and unknown emails
    return {
      ok: true,
      status: 200,
      message: 'If an account matches that email, a time-limited password reset link has been queued.',
    };
  };

  const updateProfile: KumbhParkContextValue['updateProfile'] = (input) => {
    if (!currentUser) return { ok: false, status: 401, message: 'Authentication required.' };
    const name = input.name.trim();
    const phone = input.phone.replace(/[\s-]/g, '');
    if (!name) return { ok: false, status: 422, message: 'Name cannot be empty.' };
    if (!isValidIndianPhone(phone)) {
      return { ok: false, status: 422, message: 'Phone number must be 10 digits.' };
    }

    let updatedUser: User | undefined;
    setState((prev) => {
      const next = { ...prev };
      next.users = prev.users.map((u) => {
        if (u.id !== currentUser.id) return u;
        updatedUser = {
          ...u,
          name,
          phone,
          defaultVehicleNumber:
            input.defaultVehicleNumber !== undefined
              ? input.defaultVehicleNumber.trim().toUpperCase()
              : u.defaultVehicleNumber,
        };
        return updatedUser;
      });
      return next;
    });

    return { ok: true, status: 200, message: 'Profile updated.', data: updatedUser };
  };

  const requestAccountDeletion: KumbhParkContextValue['requestAccountDeletion'] = () => {
    if (!currentUser) return { ok: false, status: 401, message: 'Authentication required.' };

    // FR-USER-02: Active accepted bookings block deletion with explanation
    const hasActiveAccepted = state.bookings.some((b) => {
      if (b.status !== 'accepted') return false;
      if (!isFutureBookingDate(b.date, b.endTime)) return false;
      if (currentUser.role === 'visitor') return b.visitorId === currentUser.id;
      if (currentUser.role === 'owner') {
        const space = state.listings.find((s) => s.id === b.parkingId);
        return space?.ownerId === currentUser.id;
      }
      return false;
    });

    if (hasActiveAccepted) {
      return {
        ok: false,
        status: 409,
        message:
          'Account deletion is blocked while you have active accepted future bookings. Cancel or complete them first.',
      };
    }

    setState((prev) => {
      const next = { ...prev };
      next.users = prev.users.map((u) =>
        u.id === currentUser.id
          ? {
              ...u,
              name: 'Deleted User',
              email: `deleted_${u.id}@anonymised.local`,
              phone: '0000000000',
              status: 'deleted',
            }
          : u
      );
      next.listings = prev.listings.map((s) =>
        s.ownerId === currentUser.id ? { ...s, status: 'removed', available: false } : s
      );
      next.currentUserId = null;
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'user.deleted',
        targetType: 'user',
        targetId: currentUser.id,
        targetLabel: currentUser.email,
        reason: 'User-requested account deletion.',
      });
      return next;
    });

    return { ok: true, status: 200, message: 'Your account has been anonymised and removed.' };
  };

  const requestBooking: KumbhParkContextValue['requestBooking'] = (input) => {
    if (!currentUser) {
      return { ok: false, status: 401, message: 'Please sign in as a Visitor to request parking.' };
    }
    // FR-BOOK-04: Only visitors can request
    if (currentUser.role !== 'visitor') {
      return {
        ok: false,
        status: 403,
        message: 'Only Visitor accounts can request bookings. Owners and Admins cannot book spaces.',
      };
    }

    const space = state.listings.find((s) => s.id === input.parkingId);
    if (!space || space.status !== 'approved' || !space.available || space.suspendedByAdmin) {
      return { ok: false, status: 404, message: 'This parking space is not available for booking.' };
    }
    if (space.ownerId === currentUser.id) {
      return { ok: false, status: 403, message: 'Owners cannot book their own listing.' };
    }

    // Idempotency guard (F4 / NFR-20)
    const duplicateKey = state.bookings.find((b) => b.idempotencyKey === input.idempotencyKey);
    if (duplicateKey) {
      return { ok: true, status: 200, message: 'Request already recorded.', data: duplicateKey };
    }

    if (!input.date || !input.startTime || !input.endTime || !input.vehicleNumber.trim()) {
      return { ok: false, status: 422, message: 'Date, start time, end time, and vehicle number are required.' };
    }
    if (!isFutureSlotIST(input.date, input.startTime)) {
      return { ok: false, status: 422, message: 'Booking start date and time must be in the future (IST).' };
    }
    const hours = computeHoursBetween(input.startTime, input.endTime);
    if (hours <= 0) {
      return { ok: false, status: 422, message: 'End time must be after start time.' };
    }

    // Transactional overlap + capacity check (FR-BOOK-02, FR-BOOK-03)
    const check = checkSlotAvailability(space.id, input.date, input.startTime, input.endTime);
    if (!check.available) {
      return { ok: false, status: 409, message: check.reason || 'Selected time slot overlaps an existing booking.' };
    }

    const refNum = Math.floor(1000 + Math.random() * 9000);
    const newBooking: Booking = {
      id: `book-${Date.now()}`,
      tenantId: TENANT_ID,
      referenceCode: `KP-2027-${refNum}`,
      parkingId: space.id,
      visitorId: currentUser.id,
      date: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
      vehicleNumber: input.vehicleNumber.trim().toUpperCase(),
      status: 'pending',
      estimatedAmountInr: Math.round(hours * space.pricePerHour),
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      const next = { ...prev };
      next.bookings = [newBooking, ...prev.bookings];
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'booking.requested',
        targetType: 'booking',
        targetId: newBooking.id,
        targetLabel: `${newBooking.referenceCode} (${space.title})`,
        newValue: 'pending',
      });
      pushNotification(
        next,
        space.ownerId,
        'New booking request',
        `${currentUser.name} requested ${space.title} for ${input.date} (${input.startTime}–${input.endTime}).`,
        'info'
      );
      return next;
    });

    return { ok: true, status: 201, message: 'Booking request submitted (Pending owner approval).', data: newBooking };
  };

  const cancelBooking: KumbhParkContextValue['cancelBooking'] = (bookingId) => {
    if (!currentUser) return { ok: false, status: 401, message: 'Authentication required.' };
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) return { ok: false, status: 404, message: 'Booking not found.' };
    if (booking.visitorId !== currentUser.id) {
      return { ok: false, status: 403, message: 'You can only cancel your own bookings.' };
    }
    if (booking.status === 'cancelled') {
      return { ok: true, status: 200, message: 'Booking already cancelled.', data: booking };
    }
    if (booking.status !== 'pending' && booking.status !== 'accepted') {
      return { ok: false, status: 409, message: `Cannot cancel a ${booking.status} booking.` };
    }
    if (!isFutureBookingDate(booking.date, booking.endTime)) {
      return { ok: false, status: 422, message: 'Past bookings cannot be cancelled.' };
    }

    const oldStatus = booking.status;
    let updated: Booking | undefined;
    const space = state.listings.find((s) => s.id === booking.parkingId);

    setState((prev) => {
      const next = { ...prev };
      next.bookings = prev.bookings.map((b) => {
        if (b.id !== bookingId) return b;
        updated = { ...b, status: 'cancelled', decidedAt: new Date().toISOString() };
        return updated;
      });
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'booking.cancelled',
        targetType: 'booking',
        targetId: booking.id,
        targetLabel: `${booking.referenceCode}`,
        oldValue: oldStatus,
        newValue: 'cancelled',
      });
      if (space) {
        pushNotification(
          next,
          space.ownerId,
          'Booking cancelled by visitor',
          `Request ${booking.referenceCode} for ${space.title} was cancelled and the slot is released.`,
          'info'
        );
      }
      return next;
    });

    return { ok: true, status: 200, message: 'Booking cancelled and slot released.', data: updated };
  };

  const decideBooking: KumbhParkContextValue['decideBooking'] = (bookingId, decision, reason) => {
    if (!currentUser) return { ok: false, status: 401, message: 'Authentication required.' };
    if (currentUser.role !== 'owner') {
      return { ok: false, status: 403, message: 'Only listing owners can accept or reject requests.' };
    }

    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) return { ok: false, status: 404, message: 'Booking not found.' };

    const space = state.listings.find((s) => s.id === booking.parkingId);
    if (!space || space.ownerId !== currentUser.id) {
      setState((prev) => {
        const next = { ...prev };
        appendAudit(next, {
          actorId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: 'authz.ownership_denied',
          targetType: 'booking',
          targetId: bookingId,
          targetLabel: booking.referenceCode,
          reason: 'Attempted decision on another owner’s listing.',
        });
        return next;
      });
      return { ok: false, status: 403, message: 'Forbidden: you do not own this listing.' };
    }

    if (booking.status !== 'pending') {
      return { ok: false, status: 409, message: 'Request is no longer pending.' };
    }

    if (decision === 'accepted') {
      // Recheck accepted conflicts against capacity
      const reqStart = toMinutes(booking.startTime);
      const reqEnd = toMinutes(booking.endTime);
      const acceptedOverlaps = state.bookings.filter((b) => {
        if (b.id === booking.id || b.parkingId !== space.id || b.date !== booking.date) return false;
        if (b.status !== 'accepted') return false;
        return reqStart < toMinutes(b.endTime) && reqEnd > toMinutes(b.startTime);
      });
      if (acceptedOverlaps.length >= space.capacity) {
        return {
          ok: false,
          status: 409,
          message: `Cannot accept: listing capacity (${space.capacity}) is already reached by accepted bookings for this time window.`,
        };
      }
    }

    let updated: Booking | undefined;
    setState((prev) => {
      const next = { ...prev };
      next.bookings = prev.bookings.map((b) => {
        if (b.id !== bookingId) return b;
        updated = {
          ...b,
          status: decision,
          decisionReason: reason?.trim() || undefined,
          decidedAt: new Date().toISOString(),
        };
        return updated;
      });
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: `booking.${decision}`,
        targetType: 'booking',
        targetId: booking.id,
        targetLabel: `${booking.referenceCode} (${space.title})`,
        oldValue: 'pending',
        newValue: decision,
        reason: reason?.trim(),
      });
      pushNotification(
        next,
        booking.visitorId,
        decision === 'accepted'
          ? `Booking accepted · ${booking.referenceCode}`
          : `Booking declined · ${space.title}`,
        decision === 'accepted'
          ? `${space.title} confirmed your slot on ${booking.date}. View host contact details below.`
          : `Your request for ${space.title} was declined.${reason ? ` Note: ${reason}` : ''}`,
        decision === 'accepted' ? 'success' : 'warning'
      );
      return next;
    });

    return { ok: true, status: 200, message: `Booking ${decision}.`, data: updated };
  };

  const createListing: KumbhParkContextValue['createListing'] = (input) => {
    if (!currentUser) return { ok: false, status: 401, message: 'Authentication required.' };
    if (currentUser.role !== 'owner') {
      return { ok: false, status: 403, message: 'Only Parking Owners can submit listings.' };
    }

    if (!input.title.trim() || !input.area.trim() || !input.description.trim()) {
      return { ok: false, status: 422, message: 'Title, area, and description are required.' };
    }
    if (input.description.trim().length > 1000) {
      return { ok: false, status: 422, message: 'Description must be 1,000 characters or fewer.' };
    }
    if (!(input.pricePerHour > 0) || !(input.capacity > 0)) {
      return { ok: false, status: 422, message: 'Price per hour and capacity must be greater than 0.' };
    }

    const nowIso = new Date().toISOString();
    const newSpace: ParkingSpace = {
      id: `space-${Date.now()}`,
      tenantId: TENANT_ID,
      ownerId: currentUser.id,
      title: input.title.trim(),
      area: input.area.trim(),
      landmarkNote: input.landmarkNote.trim() || `${input.area.trim()} locality`,
      description: input.description.trim(),
      vehicleType: input.vehicleType,
      pricePerHour: Math.round(input.pricePerHour),
      capacity: Math.floor(input.capacity),
      status: 'pending',
      available: true,
      suspendedByAdmin: false,
      approxCoords: input.approxCoords,
      photos: input.photos,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setState((prev) => {
      const next = { ...prev };
      next.listings = [newSpace, ...prev.listings];
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'listing.submitted',
        targetType: 'listing',
        targetId: newSpace.id,
        targetLabel: newSpace.title,
        newValue: 'pending',
      });
      return next;
    });

    return { ok: true, status: 201, message: 'Listing submitted for admin approval.', data: newSpace };
  };

  const updateListing: KumbhParkContextValue['updateListing'] = (listingId, input) => {
    if (!currentUser) return { ok: false, status: 401, message: 'Authentication required.' };
    const existing = state.listings.find((s) => s.id === listingId);
    if (!existing) return { ok: false, status: 404, message: 'Listing not found.' };
    if (existing.ownerId !== currentUser.id) {
      return { ok: false, status: 403, message: 'Forbidden: you do not own this listing.' };
    }
    if (!input.title.trim() || !input.area.trim() || !input.description.trim()) {
      return { ok: false, status: 422, message: 'Title, area, and description are required.' };
    }
    if (!(input.pricePerHour > 0) || !(input.capacity > 0)) {
      return { ok: false, status: 422, message: 'Price and capacity must be positive.' };
    }

    // FR-LIST-03: Material edit (price, area, or capacity) on approved listing returns to pending
    const materialChange =
      existing.pricePerHour !== Math.round(input.pricePerHour) ||
      existing.area !== input.area.trim() ||
      existing.capacity !== Math.floor(input.capacity);

    const nextStatus =
      existing.status === 'rejected'
        ? 'pending'
        : existing.status === 'approved' && materialChange
        ? 'pending'
        : existing.status;

    let updated: ParkingSpace | undefined;
    setState((prev) => {
      const next = { ...prev };
      next.listings = prev.listings.map((s) => {
        if (s.id !== listingId) return s;
        updated = {
          ...s,
          title: input.title.trim(),
          area: input.area.trim(),
          landmarkNote: input.landmarkNote.trim() || `${input.area.trim()} locality`,
          description: input.description.trim(),
          vehicleType: input.vehicleType,
          pricePerHour: Math.round(input.pricePerHour),
          capacity: Math.floor(input.capacity),
          approxCoords: input.approxCoords,
          photos: input.photos,
          status: nextStatus,
          rejectionReason: nextStatus === 'pending' ? undefined : s.rejectionReason,
          updatedAt: new Date().toISOString(),
        };
        return updated;
      });
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'listing.edited',
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: input.title.trim(),
        oldValue: existing.status,
        newValue: nextStatus,
        reason: materialChange ? 'Material edit returned listing to pending review.' : undefined,
      });
      return next;
    });

    return {
      ok: true,
      status: 200,
      message:
        nextStatus === 'pending'
          ? 'Listing updated and sent to admin review before going public.'
          : 'Listing updated.',
      data: updated,
    };
  };

  const toggleListingAvailability: KumbhParkContextValue['toggleListingAvailability'] = (listingId) => {
    if (!currentUser) return { ok: false, status: 401, message: 'Authentication required.' };
    const existing = state.listings.find((s) => s.id === listingId);
    if (!existing) return { ok: false, status: 404, message: 'Listing not found.' };
    if (existing.ownerId !== currentUser.id) {
      return { ok: false, status: 403, message: 'Forbidden: you do not own this listing.' };
    }

    let updated: ParkingSpace | undefined;
    const nextAvail = !existing.available;
    setState((prev) => {
      const next = { ...prev };
      next.listings = prev.listings.map((s) => {
        if (s.id !== listingId) return s;
        updated = { ...s, available: nextAvail, updatedAt: new Date().toISOString() };
        return updated;
      });
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: nextAvail ? 'listing.resumed' : 'listing.paused',
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: existing.title,
        oldValue: String(existing.available),
        newValue: String(nextAvail),
      });
      return next;
    });

    return {
      ok: true,
      status: 200,
      message: nextAvail ? 'Listing resumed in public search.' : 'Listing paused. Existing accepted bookings stay active.',
      data: updated,
    };
  };

  const deleteListing: KumbhParkContextValue['deleteListing'] = (listingId) => {
    if (!currentUser) return { ok: false, status: 401, message: 'Authentication required.' };
    const existing = state.listings.find((s) => s.id === listingId);
    if (!existing) return { ok: false, status: 404, message: 'Listing not found.' };
    if (existing.ownerId !== currentUser.id) {
      return { ok: false, status: 403, message: 'Forbidden: you do not own this listing.' };
    }

    // FR-LIST-05: Blocked if accepted future bookings exist
    const hasActiveBookings = state.bookings.some(
      (b) => b.parkingId === listingId && b.status === 'accepted' && isFutureBookingDate(b.date, b.endTime)
    );
    if (hasActiveBookings) {
      return {
        ok: false,
        status: 409,
        message: 'Deletion blocked: this listing has active accepted future bookings. Pause it instead.',
      };
    }

    setState((prev) => {
      const next = { ...prev };
      next.listings = prev.listings.map((s) =>
        s.id === listingId ? { ...s, status: 'removed', available: false, updatedAt: new Date().toISOString() } : s
      );
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'listing.removed',
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: existing.title,
        oldValue: existing.status,
        newValue: 'removed',
      });
      return next;
    });

    return { ok: true, status: 200, message: 'Listing removed.' };
  };

  const moderateListing: KumbhParkContextValue['moderateListing'] = (listingId, decision, reason) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, status: 403, message: 'Admin privileges required.' };
    }
    if (decision === 'rejected' && !reason?.trim()) {
      return { ok: false, status: 422, message: 'A rejection reason is mandatory.' };
    }
    const existing = state.listings.find((s) => s.id === listingId);
    if (!existing) return { ok: false, status: 404, message: 'Listing not found.' };

    let updated: ParkingSpace | undefined;
    setState((prev) => {
      const next = { ...prev };
      next.listings = prev.listings.map((s) => {
        if (s.id !== listingId) return s;
        updated = {
          ...s,
          status: decision,
          rejectionReason: decision === 'rejected' ? reason?.trim() : undefined,
          updatedAt: new Date().toISOString(),
        };
        return updated;
      });
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: `listing.${decision}`,
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: existing.title,
        oldValue: existing.status,
        newValue: decision,
        reason: reason?.trim() || 'Approved after moderation check.',
      });
      pushNotification(
        next,
        existing.ownerId,
        decision === 'approved' ? `Listing approved · ${existing.title}` : `Listing rejected · ${existing.title}`,
        decision === 'approved'
          ? `${existing.title} is now live in public search.`
          : `Reason: ${reason?.trim()}`,
        decision === 'approved' ? 'success' : 'error'
      );
      return next;
    });

    return { ok: true, status: 200, message: `Listing ${decision}.`, data: updated };
  };

  const toggleSuspendListing: KumbhParkContextValue['toggleSuspendListing'] = (listingId, reason) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, status: 403, message: 'Admin privileges required.' };
    }
    if (!reason.trim()) {
      return { ok: false, status: 422, message: 'Reason is required for listing suspension/reactivation.' };
    }
    const existing = state.listings.find((s) => s.id === listingId);
    if (!existing) return { ok: false, status: 404, message: 'Listing not found.' };

    const nextSuspended = !existing.suspendedByAdmin;
    let updated: ParkingSpace | undefined;

    setState((prev) => {
      const next = { ...prev };
      next.listings = prev.listings.map((s) => {
        if (s.id !== listingId) return s;
        updated = { ...s, suspendedByAdmin: nextSuspended, updatedAt: new Date().toISOString() };
        return updated;
      });
      if (nextSuspended) {
        next.bookings = prev.bookings.map((b) =>
          b.parkingId === listingId && b.status === 'accepted' && isFutureBookingDate(b.date, b.endTime)
            ? { ...b, flaggedForAdminReview: true }
            : b
        );
      }
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: nextSuspended ? 'listing.suspended' : 'listing.reactivated',
        targetType: 'listing',
        targetId: existing.id,
        targetLabel: existing.title,
        oldValue: String(existing.suspendedByAdmin),
        newValue: String(nextSuspended),
        reason: reason.trim(),
      });
      return next;
    });

    return { ok: true, status: 200, message: nextSuspended ? 'Listing suspended.' : 'Listing reactivated.', data: updated };
  };

  const toggleSuspendUser: KumbhParkContextValue['toggleSuspendUser'] = (userId, reason) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, status: 403, message: 'Admin privileges required.' };
    }
    if (userId === currentUser.id) {
      return { ok: false, status: 422, message: 'You cannot suspend your own active admin account.' };
    }
    if (!reason.trim()) {
      return { ok: false, status: 422, message: 'A reason is required to suspend or reactivate a user.' };
    }
    const target = state.users.find((u) => u.id === userId);
    if (!target) return { ok: false, status: 404, message: 'User not found.' };

    const nextStatus = target.status === 'suspended' ? 'active' : 'suspended';
    let updated: User | undefined;

    setState((prev) => {
      const next = { ...prev };
      next.users = prev.users.map((u) => {
        if (u.id !== userId) return u;
        updated = { ...u, status: nextStatus };
        return updated;
      });
      // FR-ADM-04: Suspending hides listings and flags accepted future bookings
      if (nextStatus === 'suspended') {
        const ownerListingIds = new Set(prev.listings.filter((s) => s.ownerId === userId).map((s) => s.id));
        next.bookings = prev.bookings.map((b) =>
          (b.visitorId === userId || ownerListingIds.has(b.parkingId)) &&
          b.status === 'accepted' &&
          isFutureBookingDate(b.date, b.endTime)
            ? { ...b, flaggedForAdminReview: true }
            : b
        );
      }
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: nextStatus === 'suspended' ? 'user.suspended' : 'user.reactivated',
        targetType: 'user',
        targetId: target.id,
        targetLabel: target.name,
        oldValue: target.status,
        newValue: nextStatus,
        reason: reason.trim(),
      });
      return next;
    });

    return { ok: true, status: 200, message: `User status updated to ${nextStatus}.`, data: updated };
  };

  const promoteUserToAdmin: KumbhParkContextValue['promoteUserToAdmin'] = (userId, reason) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, status: 403, message: 'Admin privileges required.' };
    }
    if (!reason.trim()) {
      return { ok: false, status: 422, message: 'Reason is mandatory for admin role promotion.' };
    }
    const target = state.users.find((u) => u.id === userId);
    if (!target) return { ok: false, status: 404, message: 'User not found.' };

    let updated: User | undefined;
    setState((prev) => {
      const next = { ...prev };
      next.users = prev.users.map((u) => {
        if (u.id !== userId) return u;
        updated = { ...u, role: 'admin' };
        return updated;
      });
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'user.role_changed',
        targetType: 'user',
        targetId: target.id,
        targetLabel: target.name,
        oldValue: target.role,
        newValue: 'admin',
        reason: reason.trim(),
      });
      return next;
    });

    return { ok: true, status: 200, message: `${target.name} promoted to Admin.`, data: updated };
  };

  const adminOverrideBooking: KumbhParkContextValue['adminOverrideBooking'] = (bookingId, reason) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, status: 403, message: 'Admin privileges required.' };
    }
    if (!reason.trim()) {
      return { ok: false, status: 422, message: 'Reason is required for admin booking override.' };
    }
    const existing = state.bookings.find((b) => b.id === bookingId);
    if (!existing) return { ok: false, status: 404, message: 'Booking not found.' };

    let updated: Booking | undefined;
    setState((prev) => {
      const next = { ...prev };
      next.bookings = prev.bookings.map((b) => {
        if (b.id !== bookingId) return b;
        updated = {
          ...b,
          status: 'cancelled',
          decisionReason: `Admin override: ${reason.trim()}`,
          flaggedForAdminReview: false,
          decidedAt: new Date().toISOString(),
        };
        return updated;
      });
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'booking.admin_cancelled',
        targetType: 'booking',
        targetId: existing.id,
        targetLabel: existing.referenceCode,
        oldValue: existing.status,
        newValue: 'cancelled',
        reason: reason.trim(),
      });
      pushNotification(
        next,
        existing.visitorId,
        `Booking cancelled by admin · ${existing.referenceCode}`,
        `Reason: ${reason.trim()}`,
        'warning'
      );
      return next;
    });

    return { ok: true, status: 200, message: 'Booking cancelled by admin override.', data: updated };
  };

  const submitAbuseReport: KumbhParkContextValue['submitAbuseReport'] = (targetType, targetId, reason) => {
    if (!currentUser) {
      return { ok: false, status: 401, message: 'Please sign in to submit a report.' };
    }
    if (!reason.trim()) {
      return { ok: false, status: 422, message: 'Please describe the reason for reporting.' };
    }

    const listing = targetType === 'listing' ? state.listings.find((s) => s.id === targetId) : undefined;
    const user = targetType === 'user' ? state.users.find((u) => u.id === targetId) : undefined;
    const targetLabel = listing?.title || user?.name || targetId;

    let savedReport: AbuseReport | undefined;

    setState((prev) => {
      const next = { ...prev };
      // FR-SUP-01: Duplicate reports from one user on one item are merged
      const existingIdx = prev.reports.findIndex(
        (r) => r.targetType === targetType && r.targetId === targetId && r.status !== 'closed'
      );
      if (existingIdx >= 0) {
        const current = prev.reports[existingIdx];
        const alreadyReported = current.reporterIds.includes(currentUser.id);
        savedReport = {
          ...current,
          reporterIds: alreadyReported ? current.reporterIds : [...current.reporterIds, currentUser.id],
          reasons: [...current.reasons, reason.trim()],
          reportCount: alreadyReported ? current.reportCount : current.reportCount + 1,
          updatedAt: new Date().toISOString(),
        };
        next.reports = prev.reports.map((r, i) => (i === existingIdx ? savedReport! : r));
      } else {
        savedReport = {
          id: `report-${Date.now()}`,
          tenantId: TENANT_ID,
          reporterIds: [currentUser.id],
          targetType,
          targetId,
          targetLabel,
          reasons: [reason.trim()],
          reportCount: 1,
          status: 'open',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        next.reports = [savedReport, ...prev.reports];
      }
      return next;
    });

    return { ok: true, status: 201, message: 'Report submitted to our moderation team.', data: savedReport };
  };

  const resolveReport: KumbhParkContextValue['resolveReport'] = (reportId, status, note) => {
    if (!currentUser || currentUser.role !== 'admin') {
      return { ok: false, status: 403, message: 'Admin privileges required.' };
    }
    let updated: AbuseReport | undefined;
    setState((prev) => {
      const next = { ...prev };
      next.reports = prev.reports.map((r) => {
        if (r.id !== reportId) return r;
        updated = { ...r, status, resolutionNote: note.trim(), updatedAt: new Date().toISOString() };
        return updated;
      });
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: `report.${status}`,
        targetType: 'report',
        targetId: reportId,
        targetLabel: updated?.targetLabel || reportId,
        reason: note.trim() || `Marked as ${status}`,
      });
      return next;
    });
    return { ok: true, status: 200, message: `Report marked ${status}.`, data: updated };
  };

  const logAdminExport = (scope: string) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    setState((prev) => {
      const next = { ...prev };
      appendAudit(next, {
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'data.exported',
        targetType: 'system',
        targetId: scope,
        targetLabel: `CSV Export (${scope})`,
        reason: 'Admin exported privacy-scoped CSV report.',
      });
      return next;
    });
  };

  const markNotificationsRead = () => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.userId === currentUser.id ? { ...n, read: true } : n
      ),
    }));
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState({
      users: INITIAL_USERS,
      listings: INITIAL_LISTINGS,
      bookings: INITIAL_BOOKINGS,
      auditLogs: INITIAL_AUDIT_LOGS,
      reports: INITIAL_REPORTS,
      notifications: INITIAL_NOTIFICATIONS,
      areas: INITIAL_AREAS,
      currentUserId: null,
      lastActivityAt: Date.now(),
      loginAttempts: {},
    });
    setSessionExpiredNotice(null);
  };

  return (
    <KumbhParkContext.Provider
      value={{
        currentUser,
        sessionExpiredNotice,
        clearSessionExpiredNotice: () => setSessionExpiredNotice(null),
        csrfToken,
        areas: state.areas,
        users: state.users,
        listings: state.listings,
        bookings: state.bookings,
        auditLogs: state.auditLogs,
        reports: state.reports,
        notifications: state.notifications,
        register,
        login,
        quickSwitchDemoUser,
        logout,
        requestPasswordReset,
        updateProfile,
        requestAccountDeletion,
        simulateSessionTimeout,
        getPublicListings,
        searchPublicListings,
        getPublicListingById,
        checkSlotAvailability,
        requestBooking,
        cancelBooking,
        decideBooking,
        createListing,
        updateListing,
        toggleListingAvailability,
        deleteListing,
        moderateListing,
        toggleSuspendListing,
        toggleSuspendUser,
        promoteUserToAdmin,
        adminOverrideBooking,
        resolveReport,
        logAdminExport,
        submitAbuseReport,
        markNotificationsRead,
        resetDemoData,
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
