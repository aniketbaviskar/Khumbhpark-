import React from 'react';
import { ArrowRight, Compass, HeartHandshake, ShieldCheck, Users } from 'lucide-react';
import { AppRoute } from '../components/Layout';

export const AboutPage: React.FC<{ onNavigate: (route: AppRoute) => void }> = ({
  onNavigate,
}) => {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex flex-col gap-12">
      <div className="flex flex-col gap-4 max-w-3xl">
        <span className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
          About KumbhPark
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A]">
          Community-powered parking for Nashik–Trimbakeshwar Kumbh 2027
        </h1>
        <p className="text-base text-[#475569] leading-relaxed">
          KumbhPark was built to solve one of the hardest logistical challenges of Simhastha Kumbh Mela: connecting millions of visiting vehicles with safe, verifiable parking while empowering local Nashik and Trimbakeshwar households to earn from unused space.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
          <HeartHandshake className="w-6 h-6 text-[#059669]" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-[#0F172A]">
            Local Economic Opportunity
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Residents, societies, and small businesses around Panchavati, Tapovan, Gangapur Road, and Trimbak Road can list unused driveways and compounds at transparent hourly rates.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
          <Compass className="w-6 h-6 text-[#059669]" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-[#0F172A]">
            Predictable Arrival for Pilgrims
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Instead of circling congested approach roads, visitors can discover verified spaces in advance, compare hourly pricing, and reserve confirmed capacity before entering Nashik.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
          <ShieldCheck className="w-6 h-6 text-[#EA580C]" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-[#0F172A]">
            Trust, Privacy &amp; Moderation
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Every listing undergoes moderation before appearing in public search. Exact street addresses and host phone numbers are kept private until a booking is accepted.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
          <Users className="w-6 h-6 text-[#059669]" aria-hidden="true" />
          <h2 className="font-display text-xl font-semibold text-[#0F172A]">
            Independent Marketplace
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            KumbhPark is an independent community marketplace and does not claim official government affiliation. Authority-approved zones are labelled only when backed by documentation.
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#0F172A]">
            Ready to find or list parking?
          </h2>
          <p className="text-sm text-[#475569] mt-1">
            Explore verified Nashik spaces or register as a Parking Partner today.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'search' })}
            className="min-h-[44px] px-5 rounded-xl bg-[#059669] text-white text-sm font-semibold hover:bg-[#047857] inline-flex items-center gap-2"
          >
            Find Parking
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'contact' })}
            className="min-h-[44px] px-5 rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] text-sm font-semibold hover:border-[#059669]"
          >
            Contact Support
          </button>
        </div>
      </div>
    </div>
  );
};
