import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Flag,
  Info,
  Navigation,
  ShieldAlert,
  Star,
} from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { StatusTag } from '../components/StatusTag';
import { kumbhparkApi } from '../services/apiClient';
import { useKumbhPark } from '../services/kumbhparkStore';
import { ParkingReview, PricingSnapshot, VehicleCategory } from '../types';
import {
  computeHoursBetween,
  formatDateIST,
  formatINR,
  formatVehicleType,
} from '../utils/formatters';

const FACILITY_LABELS: Array<{ key: keyof NonNullable<import('../types').ListingFacilities>; label: string }> = [
  { key: 'covered', label: 'Covered Parking' },
  { key: 'cctv', label: 'CCTV Surveillance' },
  { key: 'securityGuard', label: 'Security Guard' },
  { key: 'lighting', label: 'Night Lighting' },
  { key: 'toilet', label: 'Restroom Access' },
  { key: 'drinkingWater', label: 'Drinking Water' },
  { key: 'evCharging', label: 'EV Charging' },
];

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
    requestBooking,
    payBooking,
    submitAbuseReport,
  } = useKumbhPark();

  const cachedListing = getPublicListingById(listingId);
  const [fetchedListing, setFetchedListing] = useState(cachedListing);
  const [loadingListing, setLoadingListing] = useState(!cachedListing);
  const [reviews, setReviews] = useState<ParkingReview[]>([]);
  const [reviewStats, setReviewStats] = useState<{ averageRating: number; reviewCount: number }>({
    averageRating: 0,
    reviewCount: 0,
  });
  const listing = cachedListing || fetchedListing;

  useEffect(() => {
    let active = true;
    setLoadingListing(!cachedListing);
    Promise.all([
      fetchPublicListingById(listingId),
      kumbhparkApi.listParkingReviews(listingId),
    ])
      .then(([res, revRes]) => {
        if (!active) return;
        setFetchedListing(res);
        if (revRes.body.success && revRes.body.data) {
          setReviews(revRes.body.data.reviews);
          setReviewStats({
            averageRating: revRes.body.data.averageRating,
            reviewCount: revRes.body.data.reviewCount,
          });
        }
      })
      .finally(() => {
        if (active) setLoadingListing(false);
      });
    return () => {
      active = false;
    };
  }, [listingId, fetchPublicListingById, cachedListing]);

  const [date, setDate] = useState('2027-08-14');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('13:00');
  const [vehicleCategory, setVehicleCategory] = useState<VehicleCategory>(() =>
    cachedListing?.vehicleType === 'bike' ? 'two_wheeler' : 'car'
  );
  const [vehicleNumber, setVehicleNumber] = useState(
    currentUser?.defaultVehicleNumber || 'MH 12 RT 4821'
  );

  useEffect(() => {
    if (!listing) return;
    if (listing.vehicleType === 'bike') {
      setVehicleCategory('two_wheeler');
    } else if (listing.vehicleType === 'car' && vehicleCategory === 'two_wheeler') {
      setVehicleCategory('car');
    }
  }, [listing?.id, listing?.vehicleType]);

  useEffect(() => {
    if (currentUser?.defaultVehicleNumber) {
      setVehicleNumber(currentUser.defaultVehicleNumber);
    }
  }, [currentUser?.defaultVehicleNumber]);
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  );
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
    bookingId?: string;
    refCode?: string;
    qrToken?: string;
  } | null>(null);
  const [quotePricing, setQuotePricing] = useState<PricingSnapshot | null>(null);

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
      setQuotePricing(null);
      return;
    }
    let active = true;
    kumbhparkApi
      .quoteBooking({
        parkingId: listing.id,
        date,
        startTime,
        endTime,
        vehicleCategory,
      })
      .then((res) => {
        if (!active) return;
        if (res.body.success && res.body.data) {
          setSlotCheck({
            available: res.body.data.available,
            remainingCapacity: res.body.data.remainingCapacity,
            reason: res.body.data.reason,
          });
          setQuotePricing(res.body.data.pricing);
        } else {
          setSlotCheck({
            available: false,
            remainingCapacity: 0,
            reason: res.body.message || 'Unable to check availability.',
          });
          setQuotePricing(null);
        }
      });
    return () => {
      active = false;
    };
  }, [listing, date, startTime, endTime, vehicleCategory]);

  if (loadingListing && !listing) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 flex flex-col gap-6">
        <div className="h-8 w-44 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 h-80 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] animate-pulse" />
          <div className="lg:col-span-5 h-80 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] animate-pulse" />
        </div>
      </div>
    );
  }

  // FR-SRCH-06: Non-approved, paused, or missing listing returns 404
  if (!listing) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center flex flex-col items-center gap-4">
        <span className="font-mono text-xs font-semibold text-[#EA580C]">HTTP 404</span>
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">Listing not found</h1>
        <p className="text-sm text-[#475569]">
          This parking space may have been paused, removed by the owner, or is still awaiting admin approval.
        </p>
        <div className="flex items-center gap-3 mt-2">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'search' })}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#059669] text-white text-sm font-semibold hover:bg-[#047857]"
          >
            Find parking
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="min-h-[44px] px-5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#0F172A]"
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
      vehicleCategory,
    });

    if (res.ok && res.data) {
      setFeedback({
        ok: true,
        message: res.message,
        bookingId: res.data.id,
        refCode: res.data.referenceCode,
        qrToken: res.data.qrToken,
      });
      setPaymentMessage(null);
      setIdempotencyKey(`req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
      const quoteRes = await kumbhparkApi.quoteBooking({
        parkingId: listing.id,
        date,
        startTime,
        endTime,
        vehicleCategory,
      });
      if (quoteRes.body.success && quoteRes.body.data) {
        setSlotCheck({
          available: quoteRes.body.data.available,
          remainingCapacity: quoteRes.body.data.remainingCapacity,
          reason: quoteRes.body.data.reason,
        });
        setQuotePricing(quoteRes.body.data.pricing);
      }
    } else {
      setFeedback({ ok: false, message: res.message });
    }
    setSubmitting(false);
  };

  const handlePayNow = async () => {
    if (!feedback?.bookingId || paying) return;
    setPaying(true);
    const res = await payBooking(feedback.bookingId);
    setPaymentMessage({ ok: res.ok, text: res.message });
    setPaying(false);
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
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#059669] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Find Parking
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Listing Details (Public Projection) */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <StatusTag
                status="approved"
                labelOverride={
                  listing.verificationTier === 'authority_approved'
                    ? 'Authority Approved'
                    : 'Verified Private'
                }
              />
              <span className="text-xs font-semibold text-[#475569]">
                {formatVehicleType(listing.vehicleType)}
                {listing.operatingHours
                  ? ` · Open ${listing.operatingHours.openTime}–${listing.operatingHours.closeTime}`
                  : ''}
                {listing.minHours ? ` · Min ${listing.minHours}h` : ''}
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-tight">
              {listing.title}
            </h1>
            <p className="text-base text-[#475569]">
              {listing.area}, Nashik
              <span aria-hidden="true"> · </span>
              {listing.landmarkNote}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#F8FAFC] rounded-2xl p-5 border border-[#E2E8F0]">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-[#475569]">Hourly rate</span>
              <span className="font-mono text-xl sm:text-2xl font-bold text-[#059669] tabular-nums">
                {formatINR(listing.pricePerHour)}/hr
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-[#475569]">Capacity</span>
              <span className="font-display text-xl sm:text-2xl font-semibold text-[#0F172A] tabular-nums">
                {listing.capacity} {listing.capacity === 1 ? 'vehicle' : 'vehicles'}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-[#475569]">Host</span>
              <span className="font-display text-xl sm:text-2xl font-semibold text-[#0F172A] truncate">
                {listing.hostDisplayName}
              </span>
            </div>
          </div>

          {listing.photos && listing.photos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {listing.photos.map((photo) => {
                const src = photo.url || photo.dataUrl;
                if (!src) return null;
                return (
                  <img
                    key={photo.id}
                    src={src}
                    alt={listing.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover rounded-xl border border-[#E2E8F0]"
                  />
                );
              })}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">About this space</h2>
            <p className="text-base text-[#475569] leading-relaxed max-w-prose">
              {listing.description}
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Privacy protection: exact street address and host phone number are revealed only after the owner accepts your booking request.
            </p>
          </div>

          {listing.facilities &&
            FACILITY_LABELS.some((f) => Boolean(listing.facilities?.[f.key])) && (
              <div className="flex flex-col gap-2.5">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  Facilities &amp; Security
                </h2>
                <div className="flex flex-wrap gap-2">
                  {FACILITY_LABELS.filter((f) => Boolean(listing.facilities?.[f.key])).map((f) => (
                    <span
                      key={f.key}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5] text-[#065F46] border border-[#059669]/20 text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                      {f.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

          {listing.pricingConfig && (
            <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-2">
              <h2 className="font-display text-sm font-semibold text-[#0F172A]">
                Hourly Rate Breakdown
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {listing.pricingConfig.bikeRate ? (
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-2.5">
                    <span className="text-[#64748B] block">Two-wheeler</span>
                    <span className="font-mono font-bold text-[#0F172A]">
                      {formatINR(listing.pricingConfig.bikeRate)}/hr
                    </span>
                  </div>
                ) : null}
                {listing.pricingConfig.carRate ? (
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-2.5">
                    <span className="text-[#64748B] block">Car</span>
                    <span className="font-mono font-bold text-[#0F172A]">
                      {formatINR(listing.pricingConfig.carRate)}/hr
                    </span>
                  </div>
                ) : null}
                {listing.pricingConfig.suvRate ? (
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-2.5">
                    <span className="text-[#64748B] block">SUV</span>
                    <span className="font-mono font-bold text-[#0F172A]">
                      {formatINR(listing.pricingConfig.suvRate)}/hr
                    </span>
                  </div>
                ) : null}
                {listing.pricingConfig.tempoRate ? (
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-2.5">
                    <span className="text-[#64748B] block">Tempo / Bus</span>
                    <span className="font-mono font-bold text-[#0F172A]">
                      {formatINR(listing.pricingConfig.tempoRate)}/hr
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {listing.approxCoords && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#0F172A]">Approximate area map</span>
                <div className="flex items-center gap-3">
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${listing.approxCoords.lat},${listing.approxCoords.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#EA580C] hover:underline"
                  >
                    <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                    Get Directions
                  </a>
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${listing.approxCoords.lat}&mlon=${listing.approxCoords.lng}#map=16/${listing.approxCoords.lat}/${listing.approxCoords.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#059669] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    Open in OpenStreetMap
                  </a>
                </div>
              </div>
              <iframe
                title={`Approximate map for ${listing.title}`}
                src={`https://www.openstreetmap.org/export/embed.html?bbox=${(listing.approxCoords.lng - 0.01).toFixed(4)}%2C${(listing.approxCoords.lat - 0.008).toFixed(4)}%2C${(listing.approxCoords.lng + 0.01).toFixed(4)}%2C${(listing.approxCoords.lat + 0.008).toFixed(4)}&layer=mapnik&marker=${listing.approxCoords.lat.toFixed(5)}%2C${listing.approxCoords.lng.toFixed(5)}`}
                className="w-full h-56 border-0"
                loading="lazy"
              />
            </div>
          )}

          {/* Verified Visitor Reviews */}
          <div className="flex flex-col gap-3 pt-2">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Visitor Reviews
              </h2>
              {reviewStats.reviewCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F172A]">
                  <Star className="w-4 h-4 text-[#EA580C] fill-[#EA580C]" aria-hidden="true" />
                  {reviewStats.averageRating} / 5 ({reviewStats.reviewCount}{' '}
                  {reviewStats.reviewCount === 1 ? 'review' : 'reviews'})
                </span>
              )}
            </div>
            {reviews.length === 0 ? (
              <p className="text-xs text-[#64748B] bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-4">
                No verified reviews yet. Visitors with confirmed bookings can leave a review from their dashboard.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {reviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-3.5 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#0F172A]">{rev.visitorName}</span>
                      <span className="inline-flex items-center gap-1 font-mono font-bold text-[#EA580C]">
                        <Star className="w-3.5 h-3.5 fill-[#EA580C]" aria-hidden="true" />
                        {rev.rating}.0
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] leading-relaxed">{rev.comment}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#E2E8F0]">
            {!listing.approxCoords && (
              <span className="text-xs text-[#64748B]">Approximate map coordinates not provided</span>
            )}

            <button
              type="button"
              onClick={() => {
                setShowReportBox((v) => !v);
                setReportFeedback(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#DC2626]"
            >
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
              Report listing
            </button>
          </div>

          {showReportBox && (
            <form
              onSubmit={handleReportSubmit}
              className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-4 flex flex-col gap-3"
            >
              <span className="text-xs font-semibold text-[#0F172A]">
                Report inaccurate or unsafe listing
              </span>
              {!currentUser ? (
                <div className="text-xs text-[#475569] flex items-center justify-between gap-2">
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
                    className="text-[#059669] font-semibold underline"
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
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0F172A]"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[#059669] font-medium">{reportFeedback}</span>
                    <button
                      type="submit"
                      className="min-h-[36px] px-4 rounded-xl bg-[#DC2626] text-white text-xs font-semibold"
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
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-6 flex flex-col gap-4 lg:sticky lg:top-20">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0F172A]">
              Request a parking slot
            </h2>
            <p className="text-sm text-[#475569]">
              Overlap and capacity ({listing.capacity} max) are checked automatically.
            </p>
          </div>

          {!currentUser ? (
            <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-3">
              <p className="text-sm text-[#0F172A] font-medium">
                Sign in with a Visitor account to request this parking slot.
              </p>
              <p className="text-xs text-[#475569]">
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
                className="w-full min-h-[44px] rounded-xl bg-[#059669] text-white hover:bg-[#047857] text-sm font-semibold"
              >
                Sign in to request slot
              </button>
            </div>
          ) : currentUser.role !== 'visitor' ? (
            <div
              role="alert"
              className="bg-[#FEF2F2] text-[#7F1D1D] rounded-2xl border border-[#DC2626]/25 p-4 flex items-start gap-3"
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
                  <span className="text-xs font-semibold text-[#0F172A]">Date (IST)</span>
                  <span className="text-xs font-mono text-[#475569] tabular-nums">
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
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0F172A]">Start time</span>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => {
                      setStartTime(e.target.value);
                      setFeedback(null);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#0F172A]">End time</span>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => {
                      setEndTime(e.target.value);
                      setFeedback(null);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Vehicle category</span>
                <select
                  value={vehicleCategory}
                  onChange={(e) => {
                    setVehicleCategory(e.target.value as VehicleCategory);
                    setFeedback(null);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                >
                  <option
                    value="two_wheeler"
                    disabled={listing.vehicleType === 'car'}
                  >
                    Two-wheeler{listing.vehicleType === 'car' ? ' (not permitted)' : ''}
                  </option>
                  <option
                    value="car"
                    disabled={listing.vehicleType === 'bike'}
                  >
                    Car{listing.vehicleType === 'bike' ? ' (not permitted)' : ''}
                  </option>
                  <option
                    value="suv"
                    disabled={listing.vehicleType === 'bike'}
                  >
                    SUV{listing.vehicleType === 'bike' ? ' (not permitted)' : ''}
                  </option>
                  <option
                    value="tempo"
                    disabled={
                      !(listing.otherCategories || []).some((c) => c.toLowerCase().includes('tempo'))
                    }
                  >
                    Tempo
                  </option>
                  <option
                    value="bus"
                    disabled={
                      !(listing.otherCategories || []).some((c) => c.toLowerCase().includes('bus'))
                    }
                  >
                    Bus (where permitted)
                  </option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Vehicle registration number</span>
                <input
                  type="text"
                  required
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                  placeholder="MH 12 RT 4821"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono uppercase text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                />
              </label>

              {/* Live Capacity & Overlap Indicator */}
              {hours > 0 && (
                <div
                  className={`rounded-xl p-3 text-xs flex items-start gap-2 border ${
                    slotCheck.available
                      ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/20'
                      : 'bg-[#FEF2F2] text-[#7F1D1D] border-[#DC2626]/20'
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

              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 flex flex-col gap-2">
                {quotePricing ? (
                  <>
                    <div className="flex items-center justify-between text-xs text-[#475569]">
                      <span>
                        {quotePricing.billableHours} billable hr(s) × {formatINR(quotePricing.hourlyRateInr)}/hr
                      </span>
                      <span className="font-mono font-semibold text-[#0F172A]">
                        {formatINR(quotePricing.baseAmountInr)}
                      </span>
                    </div>
                    {quotePricing.specialDayMultiplier > 1 && (
                      <div className="flex items-center justify-between text-xs text-[#EA580C]">
                        <span>Special-day multiplier</span>
                        <span className="font-mono">×{quotePricing.specialDayMultiplier}</span>
                      </div>
                    )}
                    {quotePricing.taxInr > 0 && (
                      <div className="flex items-center justify-between text-xs text-[#475569]">
                        <span>Applicable GST / Tax</span>
                        <span className="font-mono">{formatINR(quotePricing.taxInr)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-sm font-bold text-[#0F172A] pt-2 border-t border-[#E2E8F0]">
                      <span>Total payable</span>
                      <span className="font-mono text-[#059669]">
                        {formatINR(quotePricing.totalAmountInr)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B]">{quotePricing.billingRule}</p>
                  </>
                ) : (
                  <p className="text-xs text-[#475569]">
                    {hours > 0
                      ? 'Checking backend pricing and schedule...'
                      : 'Select departure time after arrival time to see price breakdown.'}
                  </p>
                )}
              </div>

              {feedback && (
                <div
                  role="status"
                  className={`rounded-xl p-4 flex flex-col gap-1.5 text-sm border ${
                    feedback.ok
                      ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/20'
                      : 'bg-[#FEF2F2] text-[#7F1D1D] border-[#DC2626]/20'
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
                  {feedback.qrToken && (
                    <p className="text-xs font-mono bg-white/80 rounded-lg px-2.5 py-1.5 border border-[#059669]/20">
                      QR Credential: <strong>{feedback.qrToken}</strong>
                    </p>
                  )}
                  {feedback.ok && feedback.bookingId && (
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <button
                        type="button"
                        disabled={paying}
                        onClick={handlePayNow}
                        className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] disabled:opacity-50"
                      >
                        <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                        {paying ? 'Processing...' : 'Confirm & Pay'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate({ name: 'visitor' })}
                        className="text-xs font-semibold underline"
                      >
                        Go to My Bookings →
                      </button>
                    </div>
                  )}
                  {paymentMessage && (
                    <p
                      className={`text-xs font-medium mt-1 ${
                        paymentMessage.ok ? 'text-[#065F46]' : 'text-[#7F1D1D]'
                      }`}
                    >
                      {paymentMessage.text}
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !slotCheck.available || hours <= 0}
                className="w-full min-h-[44px] rounded-xl bg-[#059669] text-white hover:bg-[#047857] disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-semibold"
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
