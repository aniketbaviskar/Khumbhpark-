import React from 'react';
import { ArrowRight, Car, MapPin, ShieldCheck, Star } from 'lucide-react';
import { PublicParkingProjection } from '../types';
import { formatINR, formatVehicleType } from '../utils/formatters';

interface ListingCardProps {
  listing: PublicParkingProjection;
  windowAvailable?: boolean;
  onSelect: (id: string) => void;
}

export const ListingCard: React.FC<ListingCardProps> = ({
  listing,
  windowAvailable,
  onSelect,
}) => {
  const coverPhoto = listing.photos && listing.photos.length > 0 ? listing.photos[0] : null;
  const coverSrc = coverPhoto?.url || coverPhoto?.dataUrl;

  return (
    <button
      type="button"
      onClick={() => onSelect(listing.id)}
      className="group w-full h-full text-left flex flex-col justify-between bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-xs hover:shadow-md hover:border-[#059669] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]"
    >
      <div>
        {coverPhoto && coverSrc ? (
          <div className="relative h-40 w-full bg-[#F8FAFC] overflow-hidden">
            <img
              src={coverSrc}
              alt={listing.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            />
            <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/95 text-[#065F46] text-[11px] font-semibold border border-[#059669]/20 shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
              {listing.verificationTier === 'authority_approved'
                ? 'Authority Approved'
                : 'Verified Private'}
            </span>
            {windowAvailable === false ? (
              <span className="absolute top-3 right-3 inline-flex items-center px-2.5 py-1 rounded-full bg-[#FEF2F2]/95 text-[#7F1D1D] text-[11px] font-semibold shadow-xs">
                Full for window
              </span>
            ) : windowAvailable === true ? (
              <span className="absolute top-3 right-3 inline-flex items-center px-2.5 py-1 rounded-full bg-[#ECFDF5]/95 text-[#065F46] text-[11px] font-semibold shadow-xs">
                Available
              </span>
            ) : null}
          </div>
        ) : (
          <div className="px-5 pt-5 pb-1 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#065F46] text-[11px] font-semibold border border-[#059669]/20">
              <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
              {listing.verificationTier === 'authority_approved'
                ? 'Authority Approved'
                : 'Verified Private'}
            </span>
            {windowAvailable === false ? (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#FEF2F2] text-[#7F1D1D] text-[11px] font-semibold">
                Full for window
              </span>
            ) : windowAvailable === true ? (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#065F46] text-[11px] font-semibold">
                Available
              </span>
            ) : null}
          </div>
        )}

        <div className="p-5 flex flex-col gap-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-display text-lg font-semibold text-[#0F172A] group-hover:text-[#059669] transition-colors truncate">
                {listing.title}
              </h3>
              <p className="text-xs sm:text-sm text-[#475569] inline-flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-[#EA580C] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {listing.area} · {listing.landmarkNote}
                  {listing.distanceKm !== undefined ? ` · ~${listing.distanceKm} km` : ''}
                </span>
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="font-mono text-base font-bold text-[#059669] tabular-nums whitespace-nowrap">
                {formatINR(listing.pricePerHour)}
              </span>
              <span className="block text-[11px] text-[#64748B]">per hour</span>
            </div>
          </div>

          <p className="text-sm text-[#475569] line-clamp-2 leading-relaxed">
            {listing.description}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0]">
        <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs font-medium text-[#475569] tabular-nums">
          <Car className="w-3.5 h-3.5 text-[#0F172A] shrink-0" aria-hidden="true" />
          <span>{formatVehicleType(listing.vehicleType)}</span>
          <span aria-hidden="true">·</span>
          <span>
            {listing.capacity} {listing.capacity === 1 ? 'spot' : 'spots'}
          </span>
          {listing.reviewCount ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5 text-[#0F172A] font-semibold">
                <Star className="w-3 h-3 text-[#EA580C] fill-[#EA580C]" aria-hidden="true" />
                {listing.averageRating} ({listing.reviewCount})
              </span>
            </>
          ) : null}
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] whitespace-nowrap shrink-0">
          View details
          <ArrowRight
            className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </div>
    </button>
  );
};
