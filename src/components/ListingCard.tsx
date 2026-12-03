import React from 'react';
import { ArrowRight } from 'lucide-react';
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
  return (
    <button
      type="button"
      onClick={() => onSelect(listing.id)}
      className="group w-full h-full text-left flex flex-col justify-between bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-5 hover:border-[#943400] hover:bg-[#F5F3F0]/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
    >
      <div className="flex flex-col gap-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-semibold text-[#1B1C1A] group-hover:text-[#943400] transition-colors truncate">
              {listing.title}
            </h3>
            <p className="text-sm text-[#57423A]">
              {listing.area}
              <span aria-hidden="true"> · </span>
              {listing.landmarkNote}
            </p>
          </div>
          <span className="font-mono text-sm font-semibold text-[#943400] tabular-nums whitespace-nowrap shrink-0 pt-0.5">
            {formatINR(listing.pricePerHour)}/hr
          </span>
        </div>

        <p className="text-sm text-[#57423A] line-clamp-2 leading-relaxed">
          {listing.description}
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 pt-3 mt-4 border-t border-[#EAE8E5]">
        <div className="flex items-center gap-2 text-xs font-medium text-[#57423A] tabular-nums">
          <span>{formatVehicleType(listing.vehicleType)}</span>
          <span aria-hidden="true">·</span>
          <span>Cap {listing.capacity}</span>
          {windowAvailable === false && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#BA1A1A] font-semibold">Window full</span>
            </>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#943400] whitespace-nowrap shrink-0">
          View
          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </div>
    </button>
  );
};
