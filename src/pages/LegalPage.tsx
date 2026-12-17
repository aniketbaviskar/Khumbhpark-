import React from 'react';
import { ArrowLeft, FileText, Lock } from 'lucide-react';
import { AppRoute } from '../components/Layout';

interface LegalPageProps {
  kind: 'terms' | 'privacy';
  onNavigate: (route: AppRoute) => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({ kind, onNavigate }) => {
  const isTerms = kind === 'terms';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex flex-col gap-8">
      <div>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'home' })}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#059669] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Home
        </button>
      </div>

      <header className="flex flex-col gap-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#EA580C]">
          {isTerms ? (
            <FileText className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Lock className="w-4 h-4" aria-hidden="true" />
          )}
          {isTerms ? 'Platform Agreement' : 'Data Protection'}
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A]">
          {isTerms ? 'Terms & Conditions' : 'Privacy Policy'}
        </h1>
        <p className="text-sm text-[#64748B]">
          KumbhPark Marketplace · Nashik–Trimbakeshwar Simhastha Kumbh 2027
        </p>
      </header>

      {isTerms ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 flex flex-col gap-6 text-sm text-[#475569] leading-relaxed">
          <section className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              1. Independent Marketplace Role
            </h2>
            <p>
              KumbhPark connects visitors seeking temporary vehicle parking during Nashik–Trimbakeshwar Kumbh Mela 2027 with local property owners. KumbhPark is an independent marketplace and is not an official government or municipal portal.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              2. Bookings, Pricing &amp; Cancellations
            </h2>
            <p>
              Hourly quotes round fractional hours up to the next full billable hour. Confirmed slots are locked atomically against overlapping bookings and duplicate vehicle registrations. Cancellations of future pending or accepted bookings immediately release capacity and mark captured payments for refund.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              3. Host Verification &amp; Conduct
            </h2>
            <p>
              Property owners must provide accurate capacity, operating hours, vehicle support, and ownership proof. Material edits to hourly price, area, or capacity on an approved space automatically trigger re-moderation before appearing in public search.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              4. Safety &amp; Reporting
            </h2>
            <p>
              Users may report inaccurate or unsafe listings at any time. Administrators may suspend non-compliant accounts or listings and record every moderation action in an append-only audit trail.
            </p>
          </section>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 flex flex-col gap-6 text-sm text-[#475569] leading-relaxed">
          <section className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              1. Information We Collect
            </h2>
            <p>
              We store account registration details (name, email, 10-digit mobile number, role), vehicle registration numbers for bookings, and host property/payout metadata needed to coordinate reservations and settlements.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              2. Privacy-First Address &amp; Contact Protection
            </h2>
            <p>
              Exact street addresses, host mobile numbers, and payout identifiers are never exposed in public search or listing detail endpoints. Host contact details become visible to a visitor only after the host accepts that booking request.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              3. Session Security &amp; Cookies
            </h2>
            <p>
              Authentication relies on signed HttpOnly session cookies with idle-timeout enforcement and CSRF double-submit protection. Passwords are salted and hashed with scrypt and never returned in API responses.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              4. Account Deletion &amp; Retention
            </h2>
            <p>
              Visitors can request account deletion from their dashboard when no active future accepted bookings remain; personal identifiers are anonymised while financial and audit records are retained for compliance.
            </p>
          </section>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate({ name: isTerms ? 'privacy' : 'terms' })}
          className="min-h-[42px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:border-[#059669]"
        >
          {isTerms ? 'Read Privacy Policy' : 'Read Terms & Conditions'}
        </button>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'contact' })}
          className="min-h-[42px] px-4 rounded-xl bg-[#059669] text-white text-xs font-semibold hover:bg-[#047857]"
        >
          Contact Support
        </button>
      </div>
    </div>
  );
};
