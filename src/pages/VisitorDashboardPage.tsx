import React, { useMemo, useState } from 'react';
import { Bell, CheckCircle2, Info, Trash2 } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { StatusTag } from '../components/StatusTag';
import { useKumbhPark } from '../services/kumbhparkStore';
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
    updateProfile,
    requestAccountDeletion,
    markNotificationsRead,
  } = useKumbhPark();

  const [activeTab, setActiveTab] = useState<'bookings' | 'profile'>('bookings');
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Profile form state
  const [name, setName] = useState(currentUser?.name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [defaultVehicle, setDefaultVehicle] = useState(currentUser?.defaultVehicleNumber || '');
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const myBookings = useMemo(() => {
    if (!currentUser) return [];
    return bookings.filter((b) => b.visitorId === currentUser.id);
  }, [bookings, currentUser]);

  const unreadNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter((n) => n.userId === currentUser.id && !n.read);
  }, [notifications, currentUser]);

  if (!currentUser || currentUser.role !== 'visitor') {
    return null;
  }

  const handleCancel = async (bookingId: string) => {
    const res = await cancelBooking(bookingId);
    setActionMsg({ ok: res.ok, text: res.message });
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateProfile({ name, phone, defaultVehicleNumber: defaultVehicle });
    setProfileMsg({ ok: res.ok, text: res.message });
  };

  const handleDeleteAccount = async () => {
    const res = await requestAccountDeletion();
    if (!res.ok) {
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
          <p className="text-xs font-semibold text-[#57423A]">
            Visitor · {currentUser.name}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1B1C1A]">
            My bookings
          </h1>
          <p className="text-sm text-[#57423A]">
            Track host approvals, view booking references, and release slots if your plans change.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="inline-flex p-1 rounded-lg bg-[#F5F3F0] border border-[#DEC0B6]/70">
            <button
              type="button"
              onClick={() => setActiveTab('bookings')}
              className={`min-h-[36px] px-3.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === 'bookings'
                  ? 'bg-[#FFFFFF] text-[#1B1C1A]'
                  : 'text-[#57423A] hover:text-[#1B1C1A]'
              }`}
            >
              Bookings ({myBookings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`min-h-[36px] px-3.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === 'profile'
                  ? 'bg-[#FFFFFF] text-[#1B1C1A]'
                  : 'text-[#57423A] hover:text-[#1B1C1A]'
              }`}
            >
              Profile &amp; Vehicle
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'search' })}
            className="min-h-[44px] px-4 rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] text-xs font-semibold whitespace-nowrap"
          >
            Find parking
          </button>
        </div>
      </div>

      {/* In-App Notification Banner (FR-NOTF-04) */}
      {unreadNotifications.length > 0 && (
        <div
          role="status"
          className="bg-[#CDE5FF]/50 border border-[#005887]/25 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-[#005887] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-[#001D32]">
                {unreadNotifications[0].title}
              </span>
              <span className="text-xs text-[#001D32]/85">
                {unreadNotifications[0].message}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={markNotificationsRead}
            className="self-start sm:self-center text-xs font-semibold text-[#005887] hover:underline whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {actionMsg && (
        <div
          role="status"
          className={`rounded-xl p-3.5 text-xs font-medium flex items-center gap-2 ${
            actionMsg.ok ? 'bg-[#A7F2D2]/60 text-[#003828]' : 'bg-[#FFDAD6] text-[#410002]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{actionMsg.text}</span>
        </div>
      )}

      {activeTab === 'bookings' ? (
        myBookings.length === 0 ? (
          <div className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-10 text-center flex flex-col items-center gap-3">
            <h2 className="font-display text-xl font-semibold text-[#1B1C1A]">
              No booking requests yet
            </h2>
            <p className="text-sm text-[#57423A] max-w-md">
              Search approved residential driveways near Panchavati, Ramkund, or Tapovan and submit a time-slot request.
            </p>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'search' })}
              className="mt-1 min-h-[44px] px-6 rounded-lg bg-[#943400] text-[#FFFFFF] text-sm font-semibold"
            >
              Browse parking spaces
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {myBookings.map((booking) => {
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
                  className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-3">
                    <header className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="font-display text-lg font-semibold text-[#1B1C1A] truncate">
                          {spaceTitle}
                        </h2>
                        <p className="font-mono text-xs text-[#57423A] tabular-nums">
                          {booking.status === 'accepted' ? `Ref: ${booking.referenceCode} · ` : ''}
                          {booking.vehicleNumber}
                        </p>
                      </div>
                      <StatusTag status={booking.status} />
                    </header>

                    <div className="text-sm text-[#1B1C1A] font-medium tabular-nums">
                      {formatDateIST(booking.date)} · {formatTime12h(booking.startTime)} –{' '}
                      {formatTime12h(booking.endTime)}{' '}
                      <span className="font-mono text-[#943400]">
                        ({formatINR(booking.estimatedAmountInr)} est.)
                      </span>
                    </div>

                    {/* FR-BOOK-08 / FR-BOOK-10: Host PII & payment terms shown when accepted */}
                    {booking.status === 'accepted' && hostName && hostPhone && (
                      <div className="bg-[#F5F3F0] rounded-lg p-3 text-xs text-[#1B1C1A] flex flex-col gap-1">
                        <span>
                          <strong>Host:</strong> {hostName} (+91 {hostPhone})
                        </span>
                        <span className="text-[#57423A]">
                          Area: {spaceArea} · Pay host directly in cash or UPI upon arrival.
                        </span>
                      </div>
                    )}

                    {booking.status === 'pending' && (
                      <p className="text-xs text-[#57423A]">
                        Waiting for host response. Your slot is reserved against overlapping requests while pending.
                      </p>
                    )}

                    {booking.decisionReason && (
                      <div className="bg-[#FFDAD6]/50 rounded-lg p-3 text-xs text-[#410002]">
                        <strong>Note:</strong> {booking.decisionReason}
                      </div>
                    )}
                  </div>

                  {canCancel && (
                    <footer className="pt-3 border-t border-[#EAE8E5]">
                      <button
                        type="button"
                        onClick={() => handleCancel(booking.id)}
                        className="min-h-[40px] px-4 rounded-lg bg-[#FFDAD6] text-[#410002] hover:bg-[#BA1A1A] hover:text-[#FFFFFF] transition-colors text-xs font-semibold"
                      >
                        {booking.status === 'accepted' ? 'Cancel booking' : 'Cancel request'}
                      </button>
                    </footer>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleProfileSave}
            className="lg:col-span-7 bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-6 flex flex-col gap-4"
          >
            <h2 className="font-display text-xl font-semibold text-[#1B1C1A]">
              Profile &amp; default vehicle
            </h2>
            {profileMsg && (
              <div
                role="alert"
                className={`rounded-lg p-3 text-xs font-medium ${
                  profileMsg.ok ? 'bg-[#A7F2D2]/60 text-[#003828]' : 'bg-[#FFDAD6] text-[#410002]'
                }`}
              >
                {profileMsg.text}
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">Full name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#DEC0B6] text-sm"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">10-digit Indian mobile</span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#DEC0B6] text-sm font-mono"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">
                Default vehicle number (pre-fills booking requests)
              </span>
              <input
                type="text"
                value={defaultVehicle}
                onChange={(e) => setDefaultVehicle(e.target.value.toUpperCase())}
                placeholder="MH 12 RT 4821"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#DEC0B6] text-sm font-mono uppercase"
              />
            </label>

            <div className="text-xs text-[#57423A] flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Email ({currentUser.email}) changes require re-verification via support.</span>
            </div>

            <button
              type="submit"
              className="self-start min-h-[44px] px-5 rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] text-sm font-semibold"
            >
              Save changes
            </button>
          </form>

          <div className="lg:col-span-5 bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-6 flex flex-col gap-3">
            <h3 className="font-display text-lg font-semibold text-[#1B1C1A]">
              Account deletion request
            </h3>
            <p className="text-xs text-[#57423A] leading-relaxed">
              Per our data-retention policy, deleting your account anonymises your personal details. Deletion is blocked while you hold active accepted future bookings.
            </p>
            <button
              type="button"
              onClick={handleDeleteAccount}
              className="self-start inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg bg-[#FFDAD6] text-[#410002] hover:bg-[#BA1A1A] hover:text-[#FFFFFF] transition-colors text-xs font-semibold"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Request account deletion
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
