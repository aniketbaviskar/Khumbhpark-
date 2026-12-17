import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Edit3,
  Globe,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { StatusTag } from '../components/StatusTag';
import { PARTNER_TRANSLATIONS } from '../i18n/partnerTranslations';
import { kumbhparkApi } from '../services/apiClient';
import { useKumbhPark } from '../services/kumbhparkStore';
import {
  ListingAvailabilitySchedule,
  OwnerDashboardData,
  OwnerProfile,
  ParkingSpace,
  PreferredLanguage,
} from '../types';
import {
  formatDateIST,
  formatINR,
  formatTime12h,
  formatVehicleType,
} from '../utils/formatters';

interface OwnerDashboardPageProps {
  onNavigate: (route: AppRoute) => void;
}

type DashboardTab = 'overview' | 'properties' | 'bookings' | 'earnings' | 'profile';
type BookingFilterTab = 'upcoming' | 'active' | 'completed' | 'cancelled';

export const OwnerDashboardPage: React.FC<OwnerDashboardPageProps> = ({ onNavigate }) => {
  const {
    currentUser,
    listings,
    bookings,
    notifications,
    decideBooking,
    checkInBooking,
    checkOutBooking,
    toggleListingAvailability,
    updateListingSchedule,
    deleteListing,
    updateProfile,
    markNotificationsRead,
  } = useKumbhPark();

  const [lang, setLang] = useState<PreferredLanguage>(currentUser?.preferredLanguage || 'en');
  const copy = PARTNER_TRANSLATIONS[lang];

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [bookingTab, setBookingTab] = useState<BookingFilterTab>('upcoming');
  const [dashboardData, setDashboardData] = useState<OwnerDashboardData | null>(null);
  const [ownerProfile, setOwnerProfile] = useState<OwnerProfile | null>(null);
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [qrInputs, setQrInputs] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (currentUser?.preferredLanguage) {
      setLang(currentUser.preferredLanguage);
    }
    if (currentUser?.name) setProfileName(currentUser.name);
    if (currentUser?.phone) setProfilePhone(currentUser.phone);
  }, [currentUser?.preferredLanguage, currentUser?.name, currentUser?.phone]);

  // Schedule editor state
  const [scheduleTarget, setScheduleTarget] = useState<ParkingSpace | null>(null);
  const [openTime, setOpenTime] = useState('06:00');
  const [closeTime, setCloseTime] = useState('22:00');
  const [blockedDatesInput, setBlockedDatesInput] = useState('');
  const [scheduleCapacity, setScheduleCapacity] = useState('1');

  // Partner Profile form state
  const [profileName, setProfileName] = useState(currentUser?.name || '');
  const [profilePhone, setProfilePhone] = useState(currentUser?.phone || '');
  const [propertyType, setPropertyType] = useState<OwnerProfile['propertyType']>('residential');
  const [payoutUpi, setPayoutUpi] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [payoutNote, setPayoutNote] = useState('');

  const loadPartnerData = useCallback(async () => {
    const [dashRes, profRes] = await Promise.all([
      kumbhparkApi.getOwnerDashboard(),
      kumbhparkApi.getOwnerProfile(),
    ]);
    if (dashRes.body.success && dashRes.body.data) {
      setDashboardData(dashRes.body.data);
    }
    if (profRes.body.success && profRes.body.data?.profile) {
      const p = profRes.body.data.profile;
      setOwnerProfile(p);
      setPropertyType(p.propertyType);
      setPayoutNote(p.payoutAccountNote || '');
    }
  }, []);

  useEffect(() => {
    if (currentUser?.role === 'owner') {
      loadPartnerData();
    }
  }, [currentUser, loadPartnerData]);

  const myListings = useMemo(() => {
    if (!currentUser) return [];
    return listings.filter((s) => s.ownerId === currentUser.id && s.status !== 'removed');
  }, [listings, currentUser]);

  const myListingIds = useMemo(() => new Set(myListings.map((s) => s.id)), [myListings]);

  const incomingBookings = useMemo(
    () => bookings.filter((b) => myListingIds.has(b.parkingId)),
    [bookings, myListingIds]
  );

  const filteredBookings = useMemo(() => {
    if (bookingTab === 'upcoming') {
      return incomingBookings.filter(
        (b) => b.status === 'pending' || (b.status === 'accepted' && !b.checkedInAt)
      );
    }
    if (bookingTab === 'active') {
      return incomingBookings.filter((b) => b.status === 'accepted' && Boolean(b.checkedInAt));
    }
    if (bookingTab === 'completed') {
      return incomingBookings.filter((b) => b.status === 'completed');
    }
    return incomingBookings.filter(
      (b) => b.status === 'rejected' || b.status === 'cancelled' || b.status === 'expired'
    );
  }, [incomingBookings, bookingTab]);

  const unreadNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter((n) => n.userId === currentUser.id && !n.read);
  }, [notifications, currentUser]);

  if (!currentUser || currentUser.role !== 'owner') {
    return null;
  }

  const handleDecision = async (bookingId: string, decision: 'accepted' | 'rejected') => {
    setBusyId(bookingId);
    const res = await decideBooking(bookingId, decision, rejectNotes[bookingId]);
    setBusyId(null);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) await loadPartnerData();
  };

  const handleCheckIn = async (bookingId: string) => {
    setBusyId(bookingId);
    const res = await checkInBooking(bookingId, qrInputs[bookingId]);
    setBusyId(null);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) await loadPartnerData();
  };

  const handleCheckOut = async (bookingId: string) => {
    setBusyId(bookingId);
    const res = await checkOutBooking(bookingId);
    setBusyId(null);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) await loadPartnerData();
  };

  const handlePauseToggle = async (listingId: string) => {
    setBusyId(listingId);
    const res = await toggleListingAvailability(listingId);
    setBusyId(null);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) await loadPartnerData();
  };

  const handleDelete = async (listingId: string) => {
    setBusyId(listingId);
    const res = await deleteListing(listingId);
    setBusyId(null);
    setConfirmDeleteId(null);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) await loadPartnerData();
  };

  const openScheduleEditor = (space: ParkingSpace) => {
    setScheduleTarget(space);
    setOpenTime(space.availabilitySchedule?.openTime || '06:00');
    setCloseTime(space.availabilitySchedule?.closeTime || '22:00');
    setBlockedDatesInput((space.availabilitySchedule?.blockedDates || []).join(', '));
    setScheduleCapacity(String(space.capacity));
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    const schedule: ListingAvailabilitySchedule = {
      openTime,
      closeTime,
      weeklyDays: scheduleTarget.availabilitySchedule?.weeklyDays || [
        'Mon',
        'Tue',
        'Wed',
        'Thu',
        'Fri',
        'Sat',
        'Sun',
      ],
      blockedDates: blockedDatesInput
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean),
    };
    const res = await updateListingSchedule(scheduleTarget.id, {
      availabilitySchedule: schedule,
      capacity: Number(scheduleCapacity),
    });
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setScheduleTarget(null);
      await loadPartnerData();
    }
  };

  const handleSavePartnerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setFeedback(null);
    const [userRes, profRes] = await Promise.all([
      updateProfile({
        name: profileName,
        phone: profilePhone,
        preferredLanguage: lang,
      }),
      kumbhparkApi.upsertOwnerProfile({
        propertyType,
        payoutUpi: payoutUpi.trim() || undefined,
        bankAccountNumber: bankAccountNumber.trim() || undefined,
        payoutAccountNote: payoutNote.trim() || undefined,
      }),
    ]);

    if (userRes.ok && profRes.body.success && profRes.body.data?.profile) {
      setOwnerProfile(profRes.body.data.profile);
      setBankAccountNumber('');
      setPayoutUpi('');
      setFeedback({ ok: true, text: 'Partner profile and payout preferences saved.' });
    } else {
      setFeedback({
        ok: false,
        text: profRes.body.message || userRes.message || 'Could not update profile.',
      });
    }
    setSavingProfile(false);
  };

  const kpis = dashboardData?.kpis ?? {
    totalProperties: myListings.length,
    activeListings: myListings.filter((s) => s.status === 'approved' && s.available && !s.suspendedByAdmin).length,
    pendingVerification: myListings.filter((s) => s.status === 'pending').length,
    todaysBookings: 0,
    monthlyBookings: 0,
    totalEarningsInr: 0,
    availableCapacity: myListings.reduce((acc, s) => acc + (s.available ? s.capacity : 0), 0),
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
      {/* Header & Language Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#059669]">
            Parking Partner · {currentUser.name}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A]">
            {copy.portalTitle}
          </h1>
          <p className="text-sm text-[#475569] mt-1">{copy.portalSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A]">
            <Globe className="w-4 h-4 text-[#059669]" aria-hidden="true" />
            <select
              aria-label="Partner dashboard language"
              value={lang}
              onChange={(e) => setLang(e.target.value as PreferredLanguage)}
              className="bg-transparent focus:outline-none"
            >
              <option value="en">English</option>
              <option value="mr">मराठी</option>
              <option value="hi">हिन्दी</option>
            </select>
          </label>

          <button
            type="button"
            onClick={() => onNavigate({ name: 'listing-form' })}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#059669] text-white hover:bg-[#047857] text-sm font-semibold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {copy.addListing}
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
        {(
          [
            ['overview', copy.tabs.overview],
            ['properties', `${copy.tabs.properties} (${myListings.length})`],
            ['bookings', `${copy.tabs.bookings} (${incomingBookings.length})`],
            ['earnings', copy.tabs.earnings],
            ['profile', copy.tabs.profile],
          ] as const
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            onClick={() => {
              setActiveTab(tabId);
              setFeedback(null);
            }}
            className={`min-h-[38px] px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === tabId
                ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {unreadNotifications.length > 0 && (
        <div
          role="status"
          className="bg-[#EFF6FF] border border-[#1D4ED8]/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-[#1E3A8A]">
                {unreadNotifications[0].title}
              </span>
              <span className="text-xs text-[#1E3A8A]/85">
                {unreadNotifications[0].message}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={markNotificationsRead}
            className="self-start sm:self-center text-xs font-semibold text-[#1D4ED8] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`rounded-xl p-3.5 text-xs font-medium flex items-center gap-2 border ${
            feedback.ok
              ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/20'
              : 'bg-[#FEF2F2] text-[#7F1D1D] border-[#DC2626]/20'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              [copy.kpis.totalProperties, String(kpis.totalProperties)],
              [copy.kpis.activeListings, String(kpis.activeListings)],
              [copy.kpis.pendingVerification, String(kpis.pendingVerification)],
              [copy.kpis.todaysBookings, String(kpis.todaysBookings)],
              [copy.kpis.monthlyBookings, String(kpis.monthlyBookings)],
              [copy.kpis.totalEarnings, formatINR(kpis.totalEarningsInr)],
              [copy.kpis.availableCapacity, `${kpis.availableCapacity} slots`],
            ].map(([label, val]) => (
              <div
                key={label}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-1"
              >
                <span className="text-[11px] font-medium text-[#64748B]">{label}</span>
                <span className="font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                  {val}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Pending Booking Requests
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('bookings')}
                  className="text-xs font-semibold text-[#059669] hover:underline"
                >
                  Manage all →
                </button>
              </div>
              {incomingBookings.filter((b) => b.status === 'pending').length === 0 ? (
                <p className="text-sm text-[#64748B]">No pending requests right now.</p>
              ) : (
                incomingBookings
                  .filter((b) => b.status === 'pending')
                  .slice(0, 3)
                  .map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">
                          {b.visitorName} · {b.vehicleNumber}
                        </p>
                        <p className="text-xs text-[#475569]">
                          {formatDateIST(b.date)} · {formatTime12h(b.startTime)}–{formatTime12h(b.endTime)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => handleDecision(b.id, 'accepted')}
                        className="min-h-[34px] px-3 rounded-lg bg-[#059669] text-white text-xs font-semibold shrink-0 disabled:opacity-50"
                      >
                        {copy.actions.accept}
                      </button>
                    </div>
                  ))
              )}
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">Your Properties</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('properties')}
                  className="text-xs font-semibold text-[#059669] hover:underline"
                >
                  View all →
                </button>
              </div>
              {myListings.length === 0 ? (
                <p className="text-sm text-[#64748B]">No properties registered yet.</p>
              ) : (
                myListings.slice(0, 3).map((space) => (
                  <div
                    key={space.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A] truncate">{space.title}</p>
                      <p className="text-xs text-[#475569]">
                        {space.area} · {formatINR(space.pricePerHour)}/hr · {space.capacity} slots
                      </p>
                    </div>
                    <StatusTag
                      status={
                        space.suspendedByAdmin
                          ? 'suspended'
                          : !space.available && space.status === 'approved'
                          ? 'paused'
                          : (space.status as 'pending' | 'approved' | 'rejected')
                      }
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MY PROPERTIES */}
      {activeTab === 'properties' && (
        <div className="flex flex-col gap-4">
          {scheduleTarget && (
            <form
              onSubmit={handleSaveSchedule}
              className="bg-[#F8FAFC] rounded-2xl border border-[#059669] p-5 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#0F172A]">
                  Availability &amp; Capacity · {scheduleTarget.title}
                </h2>
                <button
                  type="button"
                  onClick={() => setScheduleTarget(null)}
                  className="text-xs font-semibold text-[#475569] hover:underline"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#0F172A]">Opens at</span>
                  <input
                    type="time"
                    value={openTime}
                    onChange={(e) => setOpenTime(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs font-mono"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#0F172A]">Closes at</span>
                  <input
                    type="time"
                    value={closeTime}
                    onChange={(e) => setCloseTime(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs font-mono"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#0F172A]">Capacity</span>
                  <input
                    type="number"
                    min={1}
                    value={scheduleCapacity}
                    onChange={(e) => setScheduleCapacity(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs font-mono"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Blocked dates (YYYY-MM-DD, comma-separated)
                  </span>
                  <input
                    type="text"
                    value={blockedDatesInput}
                    onChange={(e) => setBlockedDatesInput(e.target.value)}
                    placeholder="2027-08-20, 2027-08-21"
                    className="min-h-[40px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs font-mono"
                  />
                </label>
              </div>
              <button
                type="submit"
                className="self-start min-h-[40px] px-5 rounded-xl bg-[#059669] text-white text-xs font-semibold"
              >
                Save Schedule
              </button>
            </form>
          )}

          {myListings.length === 0 ? (
            <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-8 text-center">
              <p className="text-sm font-semibold text-[#0F172A]">No properties registered yet</p>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'listing-form' })}
                className="mt-3 min-h-[40px] px-5 rounded-xl bg-[#059669] text-white text-xs font-semibold"
              >
                {copy.addListing}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myListings.map((space) => (
                <article
                  key={space.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-bold text-[#0F172A]">
                          {space.title}
                        </h3>
                        <p className="text-xs text-[#475569]">
                          {space.area} · {formatVehicleType(space.vehicleType)} ·{' '}
                          {formatINR(space.pricePerHour)}/hr · {space.capacity} slots
                        </p>
                      </div>
                      <StatusTag
                        status={
                          space.suspendedByAdmin
                            ? 'suspended'
                            : !space.available && space.status === 'approved'
                            ? 'paused'
                            : (space.status as 'pending' | 'approved' | 'rejected')
                        }
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                        {space.verificationTier === 'authority_approved'
                          ? 'Authority Approved'
                          : space.status === 'approved'
                          ? 'Private Verified'
                          : space.workflowStage === 'draft'
                          ? 'Draft'
                          : 'Pending Verification'}
                      </span>
                    </div>

                    {space.rejectionReason && (
                      <p className="text-xs text-[#7F1D1D] bg-[#FEF2F2] rounded-lg px-3 py-2">
                        Moderator note: {space.rejectionReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-3 border-t border-[#E2E8F0]">
                    <button
                      type="button"
                      onClick={() => onNavigate({ name: 'listing-form', editId: space.id })}
                      className="min-h-[36px] px-3 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      {copy.actions.edit}
                    </button>
                    <button
                      type="button"
                      onClick={() => openScheduleEditor(space)}
                      className="min-h-[36px] px-3 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1"
                    >
                      <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                      {copy.actions.schedule}
                    </button>
                    {space.status === 'approved' && !space.suspendedByAdmin && (
                      <button
                        type="button"
                        disabled={busyId === space.id}
                        onClick={() => handlePauseToggle(space.id)}
                        className="min-h-[36px] px-3 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        {space.available ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            {copy.actions.pause}
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            {copy.actions.resume}
                          </>
                        )}
                      </button>
                    )}
                    {confirmDeleteId === space.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === space.id}
                          onClick={() => handleDelete(space.id)}
                          className="min-h-[36px] px-3 rounded-lg bg-[#DC2626] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          Confirm remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(space.id)}
                        className="min-h-[36px] px-3 rounded-lg border border-[#FECACA] text-xs font-semibold text-[#DC2626] inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {copy.actions.remove}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BOOKINGS & QR CHECK-IN */}
      {activeTab === 'bookings' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['upcoming', copy.bookingsTabs.upcoming],
                ['active', copy.bookingsTabs.active],
                ['completed', copy.bookingsTabs.completed],
                ['cancelled', copy.bookingsTabs.cancelled],
              ] as const
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setBookingTab(tabKey)}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold border ${
                  bookingTab === tabKey
                    ? 'bg-[#059669] text-white border-[#059669]'
                    : 'bg-white text-[#475569] border-[#CBD5E1]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredBookings.length === 0 ? (
            <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-8 text-center text-sm text-[#475569]">
              No bookings in this category.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredBookings.map((b) => (
                <article
                  key={b.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#059669]">
                        {b.referenceCode}
                      </span>
                      <h3 className="font-display text-base font-bold text-[#0F172A]">
                        {b.listingTitle || 'Parking Space'}
                      </h3>
                    </div>
                    <StatusTag status={b.status} />
                  </div>

                  <div className="text-xs text-[#475569] grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#F8FAFC] rounded-xl p-3">
                    <span>
                      Visitor: <strong className="text-[#0F172A]">{b.visitorName}</strong>
                    </span>
                    <span>
                      Vehicle: <strong className="font-mono text-[#0F172A]">{b.vehicleNumber}</strong>
                    </span>
                    <span>
                      Date: <strong>{formatDateIST(b.date)}</strong>
                    </span>
                    <span>
                      Window: <strong>{formatTime12h(b.startTime)}–{formatTime12h(b.endTime)}</strong>
                    </span>
                    <span>
                      Amount: <strong className="font-mono text-[#0F172A]">{formatINR(b.estimatedAmountInr)}</strong>
                    </span>
                    <span>
                      Payment: <strong className="uppercase">{b.paymentStatus || 'pending'}</strong>
                    </span>
                  </div>

                  {b.status === 'pending' && (
                    <div className="flex flex-col gap-2 pt-1">
                      <input
                        type="text"
                        value={rejectNotes[b.id] || ''}
                        onChange={(e) =>
                          setRejectNotes((prev) => ({ ...prev, [b.id]: e.target.value }))
                        }
                        placeholder="Optional rejection note..."
                        className="w-full min-h-[36px] px-3 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-xs"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleDecision(b.id, 'accepted')}
                          className="flex-1 min-h-[38px] rounded-xl bg-[#059669] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {copy.actions.accept}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleDecision(b.id, 'rejected')}
                          className="flex-1 min-h-[38px] rounded-xl border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold disabled:opacity-50"
                        >
                          {copy.actions.reject}
                        </button>
                      </div>
                    </div>
                  )}

                  {b.status === 'accepted' && !b.checkedInAt && (
                    <div className="flex flex-col gap-2 pt-1 border-t border-[#E2E8F0]">
                      <div className="flex items-center gap-2 text-[11px] text-[#475569]">
                        <QrCode className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                        <span>QR check-in ready — scan or enter visitor’s KPQR token (optional)</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={qrInputs[b.id] || ''}
                          onChange={(e) =>
                            setQrInputs((prev) => ({ ...prev, [b.id]: e.target.value }))
                          }
                          placeholder="Optional KPQR token check..."
                          className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-mono"
                        />
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleCheckIn(b.id)}
                          className="min-h-[38px] px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                        >
                          {copy.actions.checkIn}
                        </button>
                      </div>
                    </div>
                  )}

                  {b.status === 'accepted' && b.checkedInAt && !b.checkedOutAt && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                      <span className="text-xs text-[#065F46] font-semibold">
                        Checked in · {new Date(b.checkedInAt).toLocaleTimeString()}
                      </span>
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => handleCheckOut(b.id)}
                        className="min-h-[38px] px-4 rounded-xl bg-[#0F172A] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        {copy.actions.checkOut}
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: EARNINGS & PAYOUTS */}
      {activeTab === 'earnings' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              [copy.earnings.gross, formatINR(dashboardData?.financials.grossEarningsInr ?? 0)],
              [copy.earnings.commission, formatINR(dashboardData?.financials.platformCommissionInr ?? 0)],
              [copy.earnings.deductions, formatINR(dashboardData?.financials.applicableDeductionsInr ?? 0)],
              [copy.earnings.net, formatINR(dashboardData?.financials.netEarningsInr ?? 0)],
              [copy.earnings.pendingPayout, formatINR(dashboardData?.financials.pendingPayoutsInr ?? 0)],
              [copy.earnings.completedPayout, formatINR(dashboardData?.financials.completedPayoutsInr ?? 0)],
            ].map(([label, val]) => (
              <div
                key={label}
                className="bg-white rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-1"
              >
                <span className="text-[11px] font-medium text-[#64748B]">{label}</span>
                <span className="font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                  {val}
                </span>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#059669]" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-[#0F172A]">
                {copy.earnings.txHistory}
              </h2>
            </div>

            {!dashboardData || dashboardData.transactions.length === 0 ? (
              <p className="p-6 text-sm text-[#475569]">
                No completed or settled transactions yet. Earnings appear here once bookings are checked out or paid.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">Reference</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Property</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Date</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Gross</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Commission</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {dashboardData.transactions.map((t) => (
                      <tr key={t.bookingId}>
                        <td className="px-4 py-3 font-mono font-semibold text-[#059669]">
                          {t.referenceCode}
                        </td>
                        <td className="px-4 py-3 text-[#0F172A]">{t.listingTitle}</td>
                        <td className="px-4 py-3">{formatDateIST(t.date)}</td>
                        <td className="px-4 py-3 font-mono">{formatINR(t.grossInr)}</td>
                        <td className="px-4 py-3 font-mono text-[#EA580C]">
                          -{formatINR(t.commissionInr)}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-[#0F172A]">
                          {formatINR(t.netInr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: PARTNER PROFILE */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleSavePartnerProfile}
          className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 max-w-2xl flex flex-col gap-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0F172A]">
                {copy.tabs.profile}
              </h2>
              <p className="text-xs text-[#475569]">
                Payout identifiers are stored securely and masked in API responses.
              </p>
            </div>
            <StatusTag
              status={
                ownerProfile?.kycStatus === 'verified'
                  ? 'approved'
                  : ownerProfile?.kycStatus || 'pending'
              }
              labelOverride={ownerProfile?.kycStatus === 'verified' ? 'KYC Verified' : undefined}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Full name</span>
              <input
                type="text"
                required
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Contact mobile</span>
              <input
                type="tel"
                required
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Property category</span>
              <select
                value={propertyType}
                onChange={(e) =>
                  setPropertyType(e.target.value as OwnerProfile['propertyType'])
                }
                className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
              >
                <option value="residential">Residential</option>
                <option value="commercial">Commercial</option>
                <option value="society">Housing Society</option>
                <option value="open_plot">Open Plot</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Preferred language</span>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as PreferredLanguage)}
                className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
              >
                <option value="en">English</option>
                <option value="mr">मराठी (Marathi)</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E2E8F0]">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">
                Update UPI ID {ownerProfile?.payoutUpi ? `(saved: ${ownerProfile.payoutUpi})` : ''}
              </span>
              <input
                type="text"
                value={payoutUpi}
                onChange={(e) => setPayoutUpi(e.target.value)}
                placeholder="name@bank"
                className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">
                Update Bank Account{' '}
                {ownerProfile?.bankAccountLast4 ? `(••••${ownerProfile.bankAccountLast4})` : ''}
              </span>
              <input
                type="password"
                value={bankAccountNumber}
                onChange={(e) => setBankAccountNumber(e.target.value)}
                placeholder="Enter account number to update"
                className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#0F172A]">Payout / IFSC note</span>
            <input
              type="text"
              value={payoutNote}
              onChange={(e) => setPayoutNote(e.target.value)}
              placeholder="e.g. SBI Panchavati Branch"
              className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
            />
          </label>

          <button
            type="submit"
            disabled={savingProfile}
            className="self-start min-h-[44px] px-6 rounded-xl bg-[#059669] text-white hover:bg-[#047857] text-sm font-semibold disabled:opacity-50"
          >
            {savingProfile ? 'Saving...' : copy.actions.saveProfile}
          </button>
        </form>
      )}
    </div>
  );
};
