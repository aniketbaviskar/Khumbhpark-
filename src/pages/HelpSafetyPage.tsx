import React from 'react';
import { ArrowRight, CreditCard, Lock, ShieldCheck } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { useKumbhPark } from '../services/kumbhparkStore';

export const HelpSafetyPage: React.FC<{ onNavigate: (route: AppRoute) => void }> = ({
  onNavigate,
}) => {
  const { areas } = useKumbhPark();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
      <section className="lg:col-span-6 flex flex-col gap-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
            Pilgrim &amp; Partner Guide
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A] mt-1">
            Help &amp; Safety Guide
          </h1>
          <p className="text-base text-[#475569] mt-2 leading-relaxed">
            Everything you need to know about verified listings, privacy protection, payments, and safe arrivals during Nashik–Trimbakeshwar Simhastha Kumbh 2027.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-4">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Platform safety &amp; trust rules
          </h2>
          <ul className="flex flex-col gap-4">
            <li className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm text-[#475569] leading-relaxed">
                Every parking listing is screened by KumbhPark moderators before appearing in public search. Authority-approved zones are labelled only when supported by verification documents.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <CreditCard className="w-5 h-5 text-[#EA580C] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm text-[#475569] leading-relaxed">
                Transparent hourly pricing is calculated upfront with fractional hours rounded up. Confirmed cancellations automatically trigger refund tracking on captured online payments.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm text-[#475569] leading-relaxed">
                Exact street addresses and host phone numbers stay private until the host accepts your booking request, and check-ins are backed by your KPQR token.
              </p>
            </li>
          </ul>
        </div>

        <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Active Nashik &amp; Trimbak Mela areas
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {areas
              .filter((a) => a.active)
              .map((area) => (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => onNavigate({ name: 'search', area: area.name })}
                  className="text-left p-3 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#059669] transition-colors"
                >
                  <span className="block text-xs font-semibold text-[#0F172A]">{area.name}</span>
                  <span className="block text-[11px] text-[#475569]">{area.zoneNote}</span>
                </button>
              ))}
          </div>
        </div>
      </section>

      <section className="lg:col-span-6 flex flex-col gap-4 lg:pt-2">
        <h2 className="font-display text-2xl font-bold text-[#0F172A]">
          Frequently asked questions
        </h2>

        <details className="bg-white rounded-2xl border border-[#E2E8F0] p-5" open>
          <summary className="font-semibold text-sm text-[#0F172A] cursor-pointer">
            How do I know my parking slot is confirmed?
          </summary>
          <p className="text-sm text-[#475569] mt-2 leading-relaxed">
            Once the host accepts your request, its status changes to Accepted on your Visitor Dashboard, your KP-2027 reference ID and KPQR check-in token are active, and host contact details become visible.
          </p>
        </details>

        <details className="bg-white rounded-2xl border border-[#E2E8F0] p-5">
          <summary className="font-semibold text-sm text-[#0F172A] cursor-pointer">
            Can I cancel if my travel plan changes?
          </summary>
          <p className="text-sm text-[#475569] mt-2 leading-relaxed">
            Yes. Open My Bookings and cancel any future pending or accepted request so the slot is released immediately for other pilgrims.
          </p>
        </details>

        <details className="bg-white rounded-2xl border border-[#E2E8F0] p-5">
          <summary className="font-semibold text-sm text-[#0F172A] cursor-pointer">
            How does KumbhPark prevent double-booking?
          </summary>
          <p className="text-sm text-[#475569] mt-2 leading-relaxed">
            Every booking checks overlapping time windows and duplicate vehicle registrations against the listing’s capacity inside an atomic database transaction.
          </p>
        </details>

        <details className="bg-white rounded-2xl border border-[#E2E8F0] p-5">
          <summary className="font-semibold text-sm text-[#0F172A] cursor-pointer">
            What happens when an owner edits an approved listing?
          </summary>
          <p className="text-sm text-[#475569] mt-2 leading-relaxed">
            If an owner changes hourly rate, locality, or vehicle capacity on an approved listing, it automatically returns to Pending Verification and hides from public search until re-approved by an admin.
          </p>
        </details>

        <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3 mt-2">
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            Need help or want to report an issue?
          </h3>
          <p className="text-sm text-[#475569]">
            Submit a support ticket directly to our Nashik operations desk or write to{' '}
            <span className="font-mono text-[#059669] font-semibold">support@kumbhpark.in</span>.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ name: 'contact' })}
              className="min-h-[42px] px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857] inline-flex items-center gap-1.5"
            >
              Contact Operations Desk
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'search' })}
              className="min-h-[42px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] text-xs font-semibold hover:border-[#059669]"
            >
              Find Parking
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
