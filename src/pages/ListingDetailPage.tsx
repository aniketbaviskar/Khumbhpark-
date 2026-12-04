import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Flag,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { StatusTag } from '../components/StatusTag';
import { useKumbhPark } from '../services/kumbhparkStore';
import {
  computeHoursBetween,
  formatDateIST,
  formatINR,
  formatVehicleType,
} from '../utils/formatters';

interface ListingDetailPageProps {
  listingId: string;
  onNavigate: (route: AppRoute) => void;
}

export const ListingDetailPage: React.FC<ListingDetailPageProps> = ({
  listingId,
  onNavigate,
}) => {
  const {
    currentUser,
    getPublicListingById,
    fetchPublicListingById,
    fetchSlotAvailability,
    requestBooking,
    submitAbuseReport,
  } = useKumbhPark();

  const cachedListing = getPublicListingById(listingId);
  const [fetchedListing, setFetchedListing] = useState(cachedListing);
  const listing = cachedListing || fetchedListing;

  useEffect(() => {
    let active = true;
    fetchPublicListingById(listingId).then((res) => {
      if (active) setFetchedListing(res);
    });
    return () => {
      active = false;
    };
  }, [listingId, fetchPublicListingById]);

  const [date, setDate] = useState('2027-08-14');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('13:00');
  const [vehicleNumber, setVehicleNumber] = useState(
    currentUser?.defaultVehicleNumber || 'MH 12 RT 4821'
  );
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string; refCode?: string } | null>(
    null
  );

  // Report listing drawer state (FR-SUP-01)
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const hours = useMemo(() => computeHoursBetween(startTime, endTime), [startTime, endTime]);

  const [slotCheck, setSlotCheck] = useState<{
    available: boolean;
    remainingCapacity: number;
    reason?: string;
  }>({ available: true, remainingCapacity: listing?.capacity ?? 0 });

  useEffect(() => {
    if (!listing) {
      setSlotCheck({ available: false, remainingCapacity: 0 });
      return;
    }
    let active = true;
    fetchSlotAvailability(listing.id, date, startTime, endTime).then((res) => {
      if (active) setSlotCheck(res);
    });
    return () => {
      active = false;
    };
  }, [listing, fetchSlotAvailability, date, startTime, endTime]);

  // FR-SRCH-06: Non-approved, paused, or missing listing returns 404
  if (!listing) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center flex flex-col items-center gap-4">
        <span className="font-mono text-xs font-semibold text-[#943400]">HTTP 404</span>
        <h1 className="font-display text-2xl font-bold text-[#1B1C1A]">Listing not found</h1>
        <p className="text-sm text-[#57423A]">
          This parking space may have been paused, removed by the owner, or is still awaiting admin approval.
        </p>
        <div className="flex items-center gap-3 mt-2">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'search' })}
            className="min-h-[44px] px-5 py-2 rounded-lg bg-[#943400] text-[#FFFFFF] text-sm font-semibold"
          >
            Search parking
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="min-h-[44px] px-5 py-2 rounded-lg border border-[#DEC0B6] bg-[#FFFFFF] text-sm font-semibold text-[#1B1C1A]"
          >
            Return home
          </button>
        </div>
      </div>
    );
  }

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFeedback(null);

    const res = await requestBooking({
      parkingId: listing.id,
      date,
      startTime,
      endTime,
      vehicleNumber,
      idempotencyKey,
    });

    if (res.ok && res.data) {
      setFeedback({
        ok: true,
        message: res.message,
        refCode: res.data.referenceCode,
      });
      setIdempotencyKey(`req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
      const refreshed = await fetchSlotAvailability(listing.id, date, startTime, endTime);
      setSlotCheck(refreshed);
    } else {
      setFeedback({ ok: false, message: res.message });
    }
    setSubmitting(false);
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await submitAbuseReport('listing', listing.id, reportReason);
    setReportFeedback(res.message);
    if (res.ok) {
      setReportReason('');
      setTimeout(() => setShowReportBox(false), 1800);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
      <div>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'search' })}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#943400] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to search results
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Listing Details (Public Projection) */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <StatusTag status="approved" labelOverride="Admin approved" />
              <span className="text-xs font-semibold text-[#57423A]">
                {formatVehicleType(listing.vehicleType)}
                <span aria-hidden="true"> · </span>
                Nashik Kumbh 2027
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1B1C1A] tracking-tight">
              {listing.title}
            </h1>
            <p className="text-base text-[#57423A]">
              {listing.area}, Nashik
              <span aria-hidden="true"> · </span>
              {listing.landmarkNote}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 bg-[#F5F3F0] rounded-xl p-5 border border-[#DEC0B6]/70">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-[#57423A]">Hourly rate</span>
              <span className="font-mono text-xl sm:text-2xl font-semibold text-[#943400] tabular-nums">
                {formatINR(listing.pricePerHour)}/hr
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-[#57423A]">Capacity</span>
              <span className="font-display text-xl sm:text-2xl font-semibold text-[#1B1C1A] tabular-nums">
                {listing.capacity} {listing.capacity === 1 ? 'vehicle' : 'vehicles'}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-[#57423A]">Host</span>
              <span className="font-display text-xl sm:text-2xl font-semibold text-[#1B1C1A] truncate">
                {listing.hostDisplayName}
              </span>
            </div>
          </div>

          {listing.photos && listing.photos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {listing.photos.map((photo) => (
                <img
                  key={photo.id}
                  src={photo.dataUrl}
                  alt={listing.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-36 object-cover rounded-lg border border-[#DEC0B6]"
                />
              ))}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-semibold text-[#1B1C1A]">About this space</h2>
            <p className="text-base text-[#57423A] leading-relaxed max-w-prose">
              {listing.description}
            </p>
            <p className="text-xs text-[#57423A] mt-1">
              Privacy protection: exact street address and host phone number are revealed only after the owner accepts your booking request.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EAE8E5]">
            {listing.approxCoords ? (
              <a
                href={`https://www.openstreetmap.org/?mlat=${listing.approxCoords.lat}&mlon=${listing.approxCoords.lng}#map=16/${listing.approxCoords.lat}/${listing.approxCoords.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#005887] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                View approximate area on map
              </a>
            ) : (
              <span className="text-xs text-[#8A7269]">Approximate map coordinates not provided</span>
            )}

            <button
              type="button"
              onClick={() => {
                setShowReportBox((v) => !v);
                setReportFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#57423A] hover:text-[#BA1A1A]"
            >
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
              Report listing
            </button>
          </div>

          {showReportBox && (
            <form
              onSubmit={handleReportSubmit}
              className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-4 flex flex-col gap-3"
            >
              <span className="text-xs font-semibold text-[#1B1C1A]">
                Report inaccurate or unsafe listing
              </span>
              {!currentUser ? (
                <div className="text-xs text-[#57423A] flex items-center justify-between gap-2">
                  <span>Please sign in to submit an abuse report.</span>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'auth',
                        mode: 'login',
                        returnTo: { name: 'listing', id: listing.id },
                      })
                    }
                    className="text-[#943400] font-semibold underline"
                  >
                    Sign in
                  </button>
                </div>
              ) : (
                <>
                  <textarea
                    rows={2}
                    required
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Describe the issue (e.g., misleading distance, unsafe access, private address exposed)..."
                    className="w-full px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A]"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[#1D6A51] font-medium">{reportFeedback}</span>
                    <button
                      type="submit"
                      className="min-h-[36px] px-4 rounded-lg bg-[#BA1A1A] text-[#FFFFFF] text-xs font-semibold"
                    >
                      Submit report
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </section>

        {/* Right Sticky Booking Form */}
        <aside className="lg:col-span-5 bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-6 flex flex-col gap-4 lg:sticky lg:top-20">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1B1C1A]">
              Request a parking slot
            </h2>
            <p className="text-sm text-[#57423A]">
              Overlap and capacity ({listing.capacity} max) are checked automatically.
            </p>
          </div>

          {!currentUser ? (
            <div className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-5 flex flex-col gap-3">
              <p className="text-sm text-[#1B1C1A] font-medium">
                Sign in with a Visitor account to request this parking slot.
              </p>
              <p className="text-xs text-[#57423A]">
                Free registration takes under a minute and lets you track host approval in real time.
              </p>
              <button
                type="button"
                onClick={() =>
                  onNavigate({
                    name: 'auth',
                    mode: 'login',
                    returnTo: { name: 'listing', id: listing.id },
                  })
                }
                className="w-full min-h-[44px] rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] text-sm font-semibold"
              >
                Sign in to request slot
              </button>
            </div>
          ) : currentUser.role !== 'visitor' ? (
            <div
              role="alert"
              className="bg-[#FFDAD6]/60 text-[#410002] rounded-xl border border-[#BA1A1A]/30 p-4 flex items-start gap-3"
            >
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold">Visitor account required</span>
                <p className="text-xs leading-relaxed">
                  You are signed in as <strong>{currentUser.role}</strong>. Per platform policy (FR-BOOK-04), owners and admins cannot request bookings.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleBookingSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1B1C1A]">Date (IST)</span>
                  <span className="text-xs font-mono text-[#57423A] tabular-nums">
                    {formatDateIST(date)}
                  </span>
                </div>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setFeedback(null);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm font-mono text-[#1B1C1A] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#1B1C1A]">Start time</span>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => {
                      setStartTime(e.target.value);
                      setFeedback(null);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm font-mono text-[#1B1C1A] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#1B1C1A]">End time</span>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => {
                      setEndTime(e.target.value);
                      setFeedback(null);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm font-mono text-[#1B1C1A] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#1B1C1A]">Vehicle registration number</span>
                <input
                  type="text"
                  required
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                  placeholder="MH 12 RT 4821"
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm font-mono uppercase text-[#1B1C1A] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
                />
              </label>

              {/* Live Capacity & Overlap Indicator */}
              {hours > 0 && (
                <div
                  className={`rounded-lg p-3 text-xs flex items-start gap-2 ${
                    slotCheck.available
                      ? 'bg-[#A7F2D2]/40 text-[#003828]'
                      : 'bg-[#FFDAD6] text-[#410002]'
                  }`}
                >
                  <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    {slotCheck.available ? (
                      <span>
                        <strong>{slotCheck.remainingCapacity}</strong> of {listing.capacity} slots available for this window.
                      </span>
                    ) : (
                      <span>{slotCheck.reason}</span>
                    )}
                  </div>
                </div>
              )}

              <div className="bg-[#F5F3F0] rounded-lg p-3.5 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#005887] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs text-[#57423A] leading-relaxed">
                  {hours > 0 ? (
                    <>
                      Estimated {hours} hrs ={' '}
                      <strong className="font-mono text-[#1B1C1A] tabular-nums">
                        {formatINR(hours * listing.pricePerHour)}
                      </strong>
                      . Payment is handled offline with the host upon arrival.
                    </>
                  ) : (
                    'Select an end time after start time to see estimated offline fee.'
                  )}
                </p>
              </div>

              {feedback && (
                <div
                  role="status"
                  className={`rounded-lg p-4 flex flex-col gap-1.5 text-sm ${
                    feedback.ok
                      ? 'bg-[#A7F2D2]/60 text-[#003828]'
                      : 'bg-[#FFDAD6] text-[#410002]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {feedback.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{feedback.ok ? `Request sent · ${feedback.refCode}` : 'Unable to submit'}</span>
                  </div>
                  <p className="text-xs">{feedback.message}</p>
                  {feedback.ok && (
                    <button
                      type="button"
                      onClick={() => onNavigate({ name: 'visitor' })}
                      className="self-start text-xs font-semibold underline mt-1"
                    >
                      Go to My Bookings →
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !slotCheck.available || hours <= 0}
                className="w-full min-h-[44px] rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-semibold"
              >
                {submitting ? 'Submitting request...' : 'Send booking request'}
              </button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
};
