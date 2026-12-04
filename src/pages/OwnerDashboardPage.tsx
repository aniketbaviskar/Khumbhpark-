import React, { useMemo, useState } from 'react';
import { Bell, CheckCircle2, PauseCircle, PlayCircle, Plus, Trash2 } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { StatusTag } from '../components/StatusTag';
import { useKumbhPark } from '../services/kumbhparkStore';
import {
  formatDateIST,
  formatINR,
  formatTime12h,
  formatVehicleType,
} from '../utils/formatters';

interface OwnerDashboardPageProps {
  onNavigate: (route: AppRoute) => void;
}

export const OwnerDashboardPage: React.FC<OwnerDashboardPageProps> = ({
  onNavigate,
}) => {
  const {
    currentUser,
    listings,
    bookings,
    users,
    notifications,
    decideBooking,
    toggleListingAvailability,
    deleteListing,
    markNotificationsRead,
  } = useKumbhPark();

  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const myListings = useMemo(() => {
    if (!currentUser) return [];
    return listings.filter((s) => s.ownerId === currentUser.id && s.status !== 'removed');
  }, [listings, currentUser]);

  const myListingIds = useMemo(() => new Set(myListings.map((s) => s.id)), [myListings]);

  const incomingRequests = useMemo(() => {
    return bookings.filter((b) => myListingIds.has(b.parkingId));
  }, [bookings, myListingIds]);

  const pendingRequests = incomingRequests.filter((b) => b.status === 'pending');
  const resolvedRequests = incomingRequests.filter((b) => b.status !== 'pending');

  const unreadNotifications = useMemo(() => {
    if (!currentUser) return [];
    return notifications.filter((n) => n.userId === currentUser.id && !n.read);
  }, [notifications, currentUser]);

  if (!currentUser || currentUser.role !== 'owner') {
    return null;
  }

  const handleDecision = async (bookingId: string, decision: 'accepted' | 'rejected') => {
    const res = await decideBooking(bookingId, decision, rejectNotes[bookingId]);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handlePauseToggle = async (listingId: string) => {
    const res = await toggleListingAvailability(listingId);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleDelete = async (listingId: string) => {
    const res = await deleteListing(listingId);
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#57423A]">
            Parking Owner · {currentUser.name}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1B1C1A]">
            Owner portal
          </h1>
          <p className="text-sm text-[#57423A]">
            Review incoming visitor requests, manage space availability, and track admin approvals.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate({ name: 'listing-form' })}
          className="self-start sm:self-auto inline-flex items-center gap-2 min-h-[44px] px-5 rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] text-sm font-semibold whitespace-nowrap"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add listing
        </button>
      </div>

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
            className="self-start sm:self-center text-xs font-semibold text-[#005887] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`rounded-xl p-3.5 text-xs font-medium flex items-center gap-2 ${
            feedback.ok ? 'bg-[#A7F2D2]/60 text-[#003828]' : 'bg-[#FFDAD6] text-[#410002]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Incoming Booking Requests */}
        <section className="lg:col-span-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[#1B1C1A]">
              Incoming requests
            </h2>
            <span className="text-xs font-semibold text-[#943400] tabular-nums">
              {pendingRequests.length} pending
            </span>
          </div>

          {pendingRequests.length === 0 ? (
            <div className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-6 text-center">
              <p className="text-sm font-medium text-[#1B1C1A]">No pending requests right now</p>
              <p className="text-xs text-[#57423A] mt-1">
                New visitor requests for your approved spaces will appear here.
              </p>
            </div>
          ) : (
            pendingRequests.map((req) => {
              const space = myListings.find((s) => s.id === req.parkingId);
              const visitor = users.find((u) => u.id === req.visitorId);
              const visitorName = req.visitorName || visitor?.name || 'Visitor';
              const visitorPhone = req.visitorPhone || visitor?.phone || 'N/A';
              const spaceTitle = req.listingTitle || space?.title;
              return (
                <article
                  key={req.id}
                  className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-5 flex flex-col gap-3"
                >
                  <header className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#1B1C1A]">
                        {visitorName}
                      </h3>
                      {/* FR-BOOK-08: Visitor phone & vehicle shown only to listing owner */}
                      <p className="font-mono text-xs text-[#57423A] tabular-nums">
                        {req.vehicleNumber} · +91 {visitorPhone}
                      </p>
                    </div>
                    <StatusTag status="pending" />
                  </header>

                  <p className="text-sm text-[#1B1C1A] tabular-nums">
                    <strong>{spaceTitle}</strong> · {formatDateIST(req.date)},{' '}
                    {formatTime12h(req.startTime)} – {formatTime12h(req.endTime)}{' '}
                    <span className="font-mono text-[#943400]">
                      ({formatINR(req.estimatedAmountInr)})
                    </span>
                  </p>

                  <input
                    type="text"
                    value={rejectNotes[req.id] || ''}
                    onChange={(e) =>
                      setRejectNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                    }
                    placeholder="Optional note (e.g. polite reason if declining)..."
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-[#DEC0B6] text-xs"
                  />

                  <footer className="flex items-center gap-2.5 pt-2 border-t border-[#EAE8E5]">
                    <button
                      type="button"
                      onClick={() => handleDecision(req.id, 'accepted')}
                      className="flex-1 min-h-[42px] px-4 rounded-lg bg-[#1D6A51] text-[#FFFFFF] hover:opacity-90 text-xs font-semibold"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision(req.id, 'rejected')}
                      className="flex-1 min-h-[42px] px-4 rounded-lg bg-[#FFDAD6] text-[#410002] hover:bg-[#BA1A1A] hover:text-[#FFFFFF] transition-colors text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </footer>
                </article>
              );
            })
          )}

          {resolvedRequests.length > 0 && (
            <div className="flex flex-col gap-3 pt-2">
              <h3 className="text-xs font-semibold text-[#57423A]">Recent decisions</h3>
              {resolvedRequests.slice(0, 5).map((req) => {
                const space = myListings.find((s) => s.id === req.parkingId);
                const visitor = users.find((u) => u.id === req.visitorId);
                const visitorName = req.visitorName || visitor?.name || 'Visitor';
                const spaceTitle = req.listingTitle || space?.title;
                return (
                  <div
                    key={req.id}
                    className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6]/60 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1B1C1A] truncate">
                        {visitorName} · {req.vehicleNumber}
                      </p>
                      <p className="text-xs text-[#57423A] tabular-nums">
                        {spaceTitle} · {formatDateIST(req.date)} ({formatTime12h(req.startTime)}–
                        {formatTime12h(req.endTime)})
                      </p>
                    </div>
                    <StatusTag status={req.status} />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: My Parking Spaces */}
        <section className="lg:col-span-6 flex flex-col gap-4">
          <h2 className="font-display text-2xl font-semibold text-[#1B1C1A]">
            My parking spaces
          </h2>

          {myListings.length === 0 ? (
            <div className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-6 text-center flex flex-col items-center gap-3">
              <p className="text-sm font-medium text-[#1B1C1A]">You have not listed any spaces yet</p>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'listing-form' })}
                className="min-h-[40px] px-4 rounded-lg bg-[#943400] text-[#FFFFFF] text-xs font-semibold"
              >
                Create your first listing
              </button>
            </div>
          ) : (
            myListings.map((space) => (
              <article
                key={space.id}
                className={`bg-[#FFFFFF] rounded-xl border p-5 flex flex-col gap-3 ${
                  space.status === 'rejected' ? 'border-[#BA1A1A]/50' : 'border-[#DEC0B6]'
                }`}
              >
                <header className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold text-[#1B1C1A] truncate">
                      {space.title}
                    </h3>
                    <p className="font-mono text-xs text-[#943400] tabular-nums">
                      {formatINR(space.pricePerHour)}/hr · Capacity {space.capacity} ·{' '}
                      {formatVehicleType(space.vehicleType)}
                    </p>
                    <p className="text-xs text-[#57423A] mt-0.5">{space.area}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {space.suspendedByAdmin ? (
                      <StatusTag status="suspended" labelOverride="Suspended" />
                    ) : !space.available && space.status === 'approved' ? (
                      <StatusTag status="paused" labelOverride="Paused" />
                    ) : (
                      <StatusTag
                        status={space.status === 'removed' ? 'cancelled' : space.status}
                        labelOverride={
                          space.status === 'pending' ? 'Pending review' : undefined
                        }
                      />
                    )}
                  </div>
                </header>

                {space.status === 'pending' && (
                  <p className="text-xs text-[#57423A]">
                    Submitted for admin moderation. Usually reviewed within 24 hours.
                  </p>
                )}

                {space.status === 'rejected' && space.rejectionReason && (
                  <div className="bg-[#FFDAD6]/60 rounded-lg p-3 text-xs text-[#410002]">
                    <strong>Admin reason:</strong> {space.rejectionReason}
                  </div>
                )}

                <footer className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EAE8E5]">
                  {space.status === 'approved' && !space.suspendedByAdmin && (
                    <button
                      type="button"
                      onClick={() => handlePauseToggle(space.id)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg bg-[#F5F3F0] border border-[#DEC0B6] text-xs font-semibold text-[#1B1C1A] hover:bg-[#EAE8E5]"
                    >
                      {space.available ? (
                        <>
                          <PauseCircle className="w-4 h-4" aria-hidden="true" />
                          Pause listing
                        </>
                      ) : (
                        <>
                          <PlayCircle className="w-4 h-4" aria-hidden="true" />
                          Resume listing
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'listing-form', editId: space.id })}
                    className="min-h-[40px] px-4 rounded-lg border border-[#DEC0B6] bg-[#FFFFFF] text-xs font-semibold text-[#943400] hover:bg-[#F5F3F0]"
                  >
                    {space.status === 'rejected' ? 'Edit & resubmit' : 'Edit'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(space.id)}
                    aria-label={`Delete ${space.title}`}
                    className="ml-auto inline-flex items-center gap-1 min-h-[40px] px-3 rounded-lg text-xs font-semibold text-[#BA1A1A] hover:bg-[#FFDAD6]/50"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    Delete
                  </button>
                </footer>
              </article>
            ))
          )}
        </section>
      </div>
    </div>
  );
};
