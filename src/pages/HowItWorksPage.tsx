import React from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Car,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { AppRoute } from '../components/Layout';

export const HowItWorksPage: React.FC<{ onNavigate: (route: AppRoute) => void }> = ({
  onNavigate,
}) => {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 flex flex-col gap-12">
      <div className="max-w-3xl flex flex-col gap-3">
        <span className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
          Platform Guide
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A]">
          How KumbhPark Works
        </h1>
        <p className="text-base text-[#475569] leading-relaxed">
          Whether you are driving into Nashik or Trimbakeshwar for Simhastha Kumbh Mela 2027 or hosting visitors in your unused compound, the process is transparent and protected at every step.
        </p>
      </div>

      {/* For Visitors */}
      <section className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-[#0F172A]">
            For Visitors &amp; Pilgrims
          </h2>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'search' })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#059669] hover:underline"
          >
            Find Parking Now
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#059669] inline-flex items-center justify-center">
              <MapPin className="w-5 h-5" aria-hidden="true" />
            </span>
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              1. Search &amp; Compare
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Filter verified spaces by Nashik or Trimbak locality, hourly rate, vehicle type, and your exact arrival/departure window.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#059669] inline-flex items-center justify-center">
              <CalendarCheck className="w-5 h-5" aria-hidden="true" />
            </span>
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              2. Request &amp; Lock Capacity
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Submit your booking with your vehicle number. Capacity is checked transactionally so your slot cannot be double-booked.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#059669] inline-flex items-center justify-center">
              <Car className="w-5 h-5" aria-hidden="true" />
            </span>
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              3. Arrive &amp; Park
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Once accepted, your booking reference (KP-2027-XXXX) and host contact details unlock in your Visitor Dashboard.
            </p>
          </div>
        </div>
      </section>

      {/* For Property Owners */}
      <section className="rounded-3xl bg-[#F8FAFC] border border-[#E2E8F0] p-6 sm:p-8 flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-bold text-[#0F172A]">
            For Property Owners &amp; Hosts
          </h2>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'auth', mode: 'register' })}
            className="min-h-[40px] px-4 rounded-xl bg-[#059669] text-white text-sm font-semibold hover:bg-[#047857] inline-flex items-center gap-1.5"
          >
            List Your Space
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FFF7ED] text-[#EA580C] inline-flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </span>
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              1. Submit &amp; Verify
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Add your driveway or compound details, capacity, hourly rate, and photos. Moderators review every listing before it goes live.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FFF7ED] text-[#EA580C] inline-flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </span>
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              2. Approve Bookings
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Receive instant notifications for incoming requests, pause availability anytime, and accept or reject reservations from your Owner Portal.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#FFF7ED] text-[#EA580C] inline-flex items-center justify-center">
              <Wallet className="w-5 h-5" aria-hidden="true" />
            </span>
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              3. Host &amp; Earn
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Turn unused residential or commercial parking into reliable income during Nashik Simhastha Kumbh 2027.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
