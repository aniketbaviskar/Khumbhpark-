import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, CreditCard, ExternalLink, Info, LogOut, Star, Trash2 } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { StatusTag } from '../components/StatusTag';
import { useKumbhPark } from '../services/kumbhparkStore';
import { FeedbackCategory, PreferredLanguage } from '../types';
import {
  formatDateIST,
  formatINR,
  formatTime12h,
  isFutureBookingDate,
} from '../utils/formatters';

interface VisitorDashboardPageProps {
  onNavigate: (route: AppRoute) => void;
}

export const VisitorDashboardPage: React.FC<VisitorDashboardPageProps> = ({
  onNavigate,
}) => {
  const {
    currentUser,
    bookings,
    listings,
    users,
    notifications,
    cancelBooking,
    extendBooking,
    payBooking,
    createBookingReview,
    updateProfile,
    logoutAll,
    requestAccountDeletion,
    markNotificationsRead,
    submitFeedback,
  } = useKumbhPark();

  const [activeTab, setActiveTab] = useState<'bookings' | 'profile'>('bookings');
  const [bookingFilter, setBookingFilter] = useState<'all' | 'upcoming' | 'active' | 'completed' | 'cancelled'>('all');
  const [extendTimes, setExtendTimes] = useState<Record<string, string>>({});
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [reviewOpenId, setReviewOpenId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewedIds, setReviewedIds] = useState<Record<string, boolean>>({});
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Profile form state
  const [name, setName] = useState(currentUser?.name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [defaultVehicle, setDefaultVehicle] = useState(currentUser?.defaultVehicleNumber || '');
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(
    currentUser?.preferredLanguage || 'en'
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fbCategory, setFbCategory] = useState<FeedbackCategory>('general');
  const [fbRating, setFbRating] = useState(5);
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbStatusMsg, setFbStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!currentUser) return;
    setName(currentUser.name || '');
    setPhone(currentUser.phone || '');
    setDefaultVehicle(currentUser.defaultVehicleNumber || '');
    setPreferredLanguage(currentUser.preferredLanguage || 'en');
  }, [currentUser?.name, currentUser?.phone, currentUser?.defaultVehicleNumber, currentUser?.preferredLanguage]);

  const myBookings = useMemo(() => {
    if (!currentUser) return [];
    return bookings.filter((b) => b.visitorId === currentUser.id);
  }, [bookings, currentUser]);

  const unreadNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter((n) => n.userId === currentUser.id && !n.read);
  }, [notifications, currentUser]);

  const visibleBookings = useMemo(() => {
    if (bookingFilter === 'upcoming') {
      return myBookings.filter((b) => b.status === 'pending' || (b.status === 'accepted' && !b.checkedInAt));
    }
    if (bookingFilter === 'active') {
      return myBookings.filter((b) => b.status === 'accepted' && Boolean(b.checkedInAt));
    }
    if (bookingFilter === 'completed') {
      return myBookings.filter((b) => b.status === 'completed');
    }
    if (bookingFilter === 'cancelled') {
      return myBookings.filter((b) => b.status === 'cancelled' || b.status === 'rejected' || b.status === 'expired');
    }
    return myBookings;
  }, [myBookings, bookingFilter]);

  if (!currentUser || currentUser.role !== 'visitor') {
    return null;
  }

  const handleCancel = async (bookingId: string) => {
    setBusyBookingId(bookingId);
    const res = await cancelBooking(bookingId);
    setConfirmCancelId(null);
    setBusyBookingId(null);
    setActionMsg({ ok: res.ok, text: res.message });
  };

  const handleExtend = async (bookingId: string, currentEnd: string) => {
    const targetTime = extendTimes[bookingId];
    if (!targetTime) {
      setActionMsg({ ok: false, text: `Select a new departure time after ${currentEnd}.` });
      return;
    }
    setBusyBookingId(bookingId);
    const res = await extendBooking(bookingId, targetTime);
    setBusyBookingId(null);
    setActionMsg({ ok: res.ok, text: res.message });
  };

  const handlePay = async (bookingId: string) => {
    setBusyBookingId(bookingId);
    const res = await payBooking(bookingId);
    setBusyBookingId(null);
    setActionMsg({ ok: res.ok, text: res.message });
  };

  const handleSubmitReview = async (e: React.FormEvent, bookingId: string) => {
    e.preventDefault();
    setBusyBookingId(bookingId);
    const res = await createBookingReview(bookingId, reviewRating, reviewComment);
    setBusyBookingId(null);
    setActionMsg({ ok: res.ok, text: res.message });
    if (res.ok || res.status === 409) {
      setReviewedIds((prev) => ({ ...prev, [bookingId]: true }));
      setReviewOpenId(null);
      setReviewComment('');
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    const res = await updateProfile({
      name,
      phone,
      defaultVehicleNumber: defaultVehicle,
      preferredLanguage,
    });
    setSavingProfile(false);
    setProfileMsg({ ok: res.ok, text: res.message });
  };

  const handleLogoutAll = async () => {
    const res = await logoutAll();
    if (res.ok) {
      onNavigate({ name: 'auth', mode: 'login' });
    } else {
      setProfileMsg({ ok: false, text: res.message });
    }
  };

  const handleDeleteAccount = async () => {
    const res = await requestAccountDeletion();
    if (!res.ok) {
      setConfirmDelete(false);
      setProfileMsg({ ok: false, text: res.message });
    } else {
      onNavigate({ name: 'home' });
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#059669]">
            Visitor · {currentUser.name}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A]">
            My bookings
          </h1>
          <p className="text-sm text-[#475569]">
            Track host approvals, manage payments, and release slots if your plans change.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('bookings');
                setActionMsg(null);
              }}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'bookings'
                  ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Bookings ({myBookings.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('profile');
                setActionMsg(null);
              }}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'profile'
                  ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Profile &amp; Vehicle
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'search' })}
            className="min-h-[44px] px-4 rounded-xl bg-[#059669] text-white hover:bg-[#047857] text-xs font-semibold whitespace-nowrap"
          >
            Find parking
          </button>
        </div>
      </div>

      {/* In-App Notification Banner (FR-NOTF-04) */}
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
            className="self-start sm:self-center text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {actionMsg && (
        <div
          role="status"
          className={`rounded-xl p-3.5 text-xs font-medium flex items-center gap-2 border ${
            actionMsg.ok
              ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/20'
              : 'bg-[#FEF2F2] text-[#7F1D1D] border-[#DC2626]/20'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{actionMsg.text}</span>
        </div>
      )}

      {activeTab === 'bookings' ? (
        myBookings.length === 0 ? (
          <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-10 text-center flex flex-col items-center gap-3">
            <h2 className="font-display text-xl font-semibold text-[#0F172A]">
              No booking requests yet
            </h2>
            <p className="text-sm text-[#475569] max-w-md">
              Search verified residential driveways near Panchavati, Ramkund, or Tapovan and submit a time-slot reservation.
            </p>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'search' })}
              className="mt-1 min-h-[44px] px-6 rounded-xl bg-[#059669] text-white text-sm font-semibold"
            >
              Find parking spaces
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', 'All'],
                  ['upcoming', 'Upcoming'],
                  ['active', 'Active'],
                  ['completed', 'Completed'],
                  ['cancelled', 'Cancelled / Expired'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBookingFilter(key)}
                  className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold border ${
                    bookingFilter === key
                      ? 'bg-[#059669] text-white border-[#059669]'
                      : 'bg-white text-[#475569] border-[#CBD5E1]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {visibleBookings.length === 0 ? (
              <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-8 text-center text-sm text-[#475569]">
                No bookings match this status filter.
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {visibleBookings.map((booking) => {
              const space = listings.find((s) => s.id === booking.parkingId);
              const owner = users.find((u) => u.id === space?.ownerId);
              const spaceTitle = booking.listingTitle || space?.title || 'Parking space';
              const spaceArea = booking.listingArea || space?.area;
              const hostName = booking.hostName || owner?.name;
              const hostPhone = booking.hostPhone || owner?.phone;
              const canCancel =
                (booking.status === 'pending' || booking.status === 'accepted') &&
                isFutureBookingDate(booking.date, booking.endTime);

              return (
                <article
                  key={booking.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-3">
                    <header className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onNavigate({ name: 'listing', id: booking.parkingId })}
                          className="font-display text-lg font-bold text-[#0F172A] hover:text-[#059669] truncate inline-flex items-center gap-1 max-w-full text-left"
                        >
                          <span className="truncate">{spaceTitle}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
                        </button>
                        <p className="font-mono text-xs text-[#475569] tabular-nums">
                          Ref: {booking.referenceCode} · {booking.vehicleNumber}
                        </p>
                      </div>
                      <StatusTag status={booking.status} />
                    </header>

                    <div className="text-sm text-[#0F172A] font-medium tabular-nums">
                      {formatDateIST(booking.date)} · {formatTime12h(booking.startTime)} –{' '}
                      {formatTime12h(booking.endTime)}{' '}
                      <span className="font-mono font-bold text-[#059669]">
                        ({formatINR(booking.estimatedAmountInr)})
                      </span>
                    </div>

                    {booking.pricingSnapshot && (
                      <div className="text-[11px] text-[#475569] bg-[#F8FAFC] rounded-xl px-3 py-2 border border-[#E2E8F0]">
                        {booking.pricingSnapshot.billableHours} billable hr(s) ×{' '}
                        {formatINR(booking.pricingSnapshot.hourlyRateInr)}/hr ·{' '}
                        Payment: <strong className="uppercase">{booking.paymentStatus || 'pending'}</strong>
                      </div>
                    )}

                    {booking.qrToken && (booking.status === 'accepted' || booking.status === 'pending') && (
                      <div className="text-xs font-mono bg-[#ECFDF5] text-[#065F46] rounded-xl px-3 py-2 border border-[#059669]/20">
                        QR Check-In Token: <strong>{booking.qrToken}</strong>
                      </div>
                    )}

                    {/* FR-BOOK-08 / FR-BOOK-10: Host PII & payment terms shown when accepted */}
                    {booking.status === 'accepted' && hostName && hostPhone && (
                      <div className="bg-[#F8FAFC] rounded-xl p-3 text-xs text-[#0F172A] flex flex-col gap-1 border border-[#E2E8F0]">
                        <span>
                          <strong>Host:</strong> {hostName} (+91 {hostPhone})
                        </span>
                        <span className="text-[#475569]">
                          Area: {spaceArea}
                        </span>
                      </div>
                    )}

                    {booking.status === 'pending' && (
                      <p className="text-xs text-[#475569]">
                        Waiting for host confirmation. Your slot is held against overlapping requests.
                      </p>
                    )}

                    {booking.decisionReason && (
                      <div className="bg-[#FEF2F2] rounded-xl p-3 text-xs text-[#7F1D1D]">
                        <strong>Note:</strong> {booking.decisionReason}
                      </div>
                    )}
                  </div>

                  {(canCancel || booking.status === 'accepted' || booking.status === 'completed') && (
                    <footer className="pt-3 border-t border-[#E2E8F0] flex flex-col gap-2.5">
                      {canCancel && (
                        <div className="flex flex-wrap items-center gap-2">
                          {booking.paymentStatus !== 'paid' && (
                            <>
                              <input
                                type="time"
                                aria-label={`Extend departure time for ${booking.referenceCode}`}
                                value={extendTimes[booking.id] || ''}
                                onChange={(e) =>
                                  setExtendTimes((prev) => ({ ...prev, [booking.id]: e.target.value }))
                                }
                                className="min-h-[36px] px-2.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-mono"
                              />
                              <button
                                type="button"
                                disabled={busyBookingId === booking.id}
                                onClick={() => handleExtend(booking.id, booking.endTime)}
                                className="min-h-[36px] px-3 rounded-lg bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] disabled:opacity-50"
                              >
                                Extend time
                              </button>
                            </>
                          )}
                          {booking.paymentStatus !== 'paid' && (
                            <button
                              type="button"
                              disabled={busyBookingId === booking.id}
                              onClick={() => handlePay(booking.id)}
                              className="min-h-[36px] px-3 rounded-lg bg-[#0F172A] text-white text-xs font-semibold hover:bg-[#1E293B] disabled:opacity-50 inline-flex items-center gap-1"
                            >
                              <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                              Pay now
                            </button>
                          )}
                          {confirmCancelId === booking.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyBookingId === booking.id}
                                onClick={() => handleCancel(booking.id)}
                                className="min-h-[36px] px-3 rounded-lg bg-[#DC2626] text-white text-xs font-semibold"
                              >
                                Confirm cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(null)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#475569]"
                              >
                                Keep
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(booking.id)}
                              className="min-h-[36px] px-3 rounded-lg bg-[#FEF2F2] text-[#7F1D1D] border border-[#FECACA] hover:bg-[#DC2626] hover:text-white transition-colors text-xs font-semibold"
                            >
                              {booking.status === 'accepted' ? 'Cancel booking' : 'Cancel request'}
                            </button>
                          )}
                        </div>
                      )}

                      {(booking.status === 'accepted' || booking.status === 'completed') &&
                        (booking.hasReview || reviewedIds[booking.id] ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#065F46]">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                            Verified review submitted
                          </span>
                        ) : (
                          <div>
                            {reviewOpenId === booking.id ? (
                              <form
                                onSubmit={(e) => handleSubmitReview(e, booking.id)}
                                className="bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-3 flex flex-col gap-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-[#0F172A]">
                                    Rate your parking experience
                                  </span>
                                  <select
                                    aria-label="Rating out of 5"
                                    value={reviewRating}
                                    onChange={(e) => setReviewRating(Number(e.target.value))}
                                    className="px-2 py-1 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold"
                                  >
                                    {[5, 4, 3, 2, 1].map((n) => (
                                      <option key={n} value={n}>
                                        {n} ★
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <textarea
                                  rows={2}
                                  required
                                  minLength={5}
                                  value={reviewComment}
                                  onChange={(e) => setReviewComment(e.target.value)}
                                  placeholder="Share arrival ease, shade, security, or host responsiveness..."
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="submit"
                                    disabled={busyBookingId === booking.id}
                                    className="min-h-[32px] px-3 rounded-lg bg-[#059669] text-white text-xs font-semibold"
                                  >
                                    Submit review
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setReviewOpenId(null)}
                                    className="min-h-[32px] px-2.5 rounded-lg text-xs text-[#475569] hover:underline"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setReviewOpenId(booking.id)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] hover:underline"
                              >
                                <Star className="w-3.5 h-3.5" aria-hidden="true" />
                                Write a verified review
                              </button>
                            )}
                          </div>
                        ))}
                    </footer>
                  )}
                </article>
              );
            })}
            </div>
            )}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleProfileSave}
            className="lg:col-span-7 bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-4"
          >
            <h2 className="font-display text-xl font-bold text-[#0F172A]">
              Profile &amp; default vehicle
            </h2>
            {profileMsg && (
              <div
                role="alert"
                className={`rounded-xl p-3 text-xs font-medium border ${
                  profileMsg.ok
                    ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/20'
                    : 'bg-[#FEF2F2] text-[#7F1D1D] border-[#DC2626]/20'
                }`}
              >
                {profileMsg.text}
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Full name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">10-digit Indian mobile</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono text-[#0F172A]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Preferred language</span>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A]"
                >
                  <option value="en">English</option>
                  <option value="mr">मराठी (Marathi)</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">
                Default vehicle number (pre-fills booking requests)
              </span>
              <input
                type="text"
                value={defaultVehicle}
                onChange={(e) => setDefaultVehicle(e.target.value.toUpperCase())}
                placeholder="MH 12 RT 4821"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono uppercase text-[#0F172A]"
              />
            </label>

            <div className="text-xs text-[#475569] flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0 text-[#059669]" aria-hidden="true" />
              <span>Email ({currentUser.email}) changes require re-verification via support.</span>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[44px] px-5 rounded-xl bg-[#059669] text-white hover:bg-[#047857] disabled:opacity-50 text-sm font-semibold"
              >
                {savingProfile ? 'Saving...' : 'Save changes'}
              </button>
              <button
                type="button"
                onClick={handleLogoutAll}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#059669] text-xs font-semibold"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Sign out all devices
              </button>
            </div>
          </form>

          <div className="lg:col-span-5 flex flex-col gap-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (fbSubmitting) return;
                setFbSubmitting(true);
                setFbStatusMsg(null);
                const res = await submitFeedback({
                  category: fbCategory,
                  rating: fbRating,
                  subject: fbSubject,
                  message: fbMessage,
                });
                setFbStatusMsg({ ok: res.ok, text: res.message });
                if (res.ok) {
                  setFbSubject('');
                  setFbMessage('');
                }
                setFbSubmitting(false);
              }}
              className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3"
            >
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                Share platform feedback
              </h3>
              {fbStatusMsg && (
                <div
                  role="status"
                  className={`rounded-xl p-2.5 text-xs font-medium border ${
                    fbStatusMsg.ok
                      ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/20'
                      : 'bg-[#FEF2F2] text-[#7F1D1D] border-[#DC2626]/20'
                  }`}
                >
                  {fbStatusMsg.text}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  aria-label="Feedback category"
                  value={fbCategory}
                  onChange={(e) => setFbCategory(e.target.value as FeedbackCategory)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs text-[#0F172A]"
                >
                  <option value="general">General</option>
                  <option value="parking_experience">Parking experience</option>
                  <option value="app_ux">App &amp; Booking UX</option>
                  <option value="safety">Safety &amp; Traffic</option>
                  <option value="bug_report">Bug report</option>
                </select>
                <select
                  aria-label="Experience rating"
                  value={fbRating}
                  onChange={(e) => setFbRating(Number(e.target.value))}
                  className="min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs text-[#0F172A]"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} ★ Rating
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                required
                minLength={3}
                value={fbSubject}
                onChange={(e) => setFbSubject(e.target.value)}
                placeholder="Subject (e.g. Panchavati signage)"
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs text-[#0F172A]"
              />
              <textarea
                rows={3}
                required
                minLength={10}
                value={fbMessage}
                onChange={(e) => setFbMessage(e.target.value)}
                placeholder="Tell us what worked well or what we can improve..."
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs text-[#0F172A]"
              />
              <button
                type="submit"
                disabled={fbSubmitting}
                className="self-start min-h-[40px] px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] disabled:opacity-50"
              >
                {fbSubmitting ? 'Sending...' : 'Submit feedback'}
              </button>
            </form>

            <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                Account deletion request
              </h3>
              <p className="text-xs text-[#475569] leading-relaxed">
                Per our data-retention policy, deleting your account anonymises your personal details. Deletion is blocked while you hold active accepted future bookings.
              </p>
              {confirmDelete ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#DC2626] text-white text-xs font-semibold"
                  >
                    Confirm permanent deletion
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="self-start inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#FEF2F2] text-[#7F1D1D] border border-[#FECACA] hover:bg-[#DC2626] hover:text-white transition-colors text-xs font-semibold"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  Request account deletion
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
