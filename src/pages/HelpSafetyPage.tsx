import React from 'react';
import { Banknote, Lock, ShieldCheck } from 'lucide-react';
import { useKumbhPark } from '../services/kumbhparkStore';
import { AppRoute } from '../components/Layout';

export const HelpSafetyPage: React.FC<{ onNavigate: (route: AppRoute) => void }> = ({
  onNavigate,
}) => {
  const { areas } = useKumbhPark();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
      <section className="lg:col-span-6 flex flex-col gap-6">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1B1C1A] mb-2">
            Help &amp; safety guide
          </h1>
          <p className="text-base text-[#57423A] leading-relaxed">
            Everything you need to know about booking, offline payments, and staying safe during Nashik Kumbh Mela 2027.
          </p>
        </div>

        <div className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-6 flex flex-col gap-4">
          <h2 className="font-display text-lg font-semibold text-[#1B1C1A]">
            Community safety rules
          </h2>
          <ul className="flex flex-col gap-4">
            <li className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#1D6A51] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm text-[#57423A] leading-relaxed">
                Every parking listing is screened by a KumbhPark admin before appearing in public search results.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <Banknote className="w-5 h-5 text-[#943400] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm text-[#57423A] leading-relaxed">
                KumbhPark is 100% free and never collects online payments. Settle agreed hourly fees directly with the host on arrival via cash or UPI.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-[#005887] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-sm text-[#57423A] leading-relaxed">
                Exact street addresses, gate codes, and phone numbers are never public — they are shared only between matched visitors and hosts after acceptance.
              </p>
            </li>
          </ul>
        </div>

        <div className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-6 flex flex-col gap-3">
          <h2 className="font-display text-lg font-semibold text-[#1B1C1A]">
            Official Nashik Mela areas covered
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {areas
              .filter((a) => a.active)
              .map((area) => (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => onNavigate({ name: 'search', area: area.name })}
                  className="text-left p-2.5 rounded-lg bg-[#F5F3F0] hover:bg-[#FBDCD1]/40 transition-colors"
                >
                  <span className="block text-xs font-semibold text-[#1B1C1A]">{area.name}</span>
                  <span className="block text-[11px] text-[#57423A]">{area.zoneNote}</span>
                </button>
              ))}
          </div>
        </div>
      </section>

      <section className="lg:col-span-6 flex flex-col gap-4 lg:pt-4">
        <h2 className="font-display text-2xl font-semibold text-[#1B1C1A]">
          Frequently asked questions
        </h2>

        <details
          className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-4"
          open
        >
          <summary className="font-semibold text-sm text-[#1B1C1A] cursor-pointer">
            How do I know my parking slot is confirmed?
          </summary>
          <p className="text-sm text-[#57423A] mt-2 leading-relaxed">
            Once the owner accepts your request, its status changes to Accepted on your Visitor Dashboard, you receive a booking reference ID (such as KP-2027-0814), and the host’s phone number becomes visible.
          </p>
        </details>

        <details className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-4">
          <summary className="font-semibold text-sm text-[#1B1C1A] cursor-pointer">
            Can I cancel if my travel plan changes?
          </summary>
          <p className="text-sm text-[#57423A] mt-2 leading-relaxed">
            Yes. Open My Bookings and click Cancel on any future pending or accepted request so the slot is released immediately for other pilgrims.
          </p>
        </details>

        <details className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-4">
          <summary className="font-semibold text-sm text-[#1B1C1A] cursor-pointer">
            How does KumbhPark prevent double-booking?
          </summary>
          <p className="text-sm text-[#57423A] mt-2 leading-relaxed">
            Every booking request checks overlapping time ranges against the listing’s capacity inside a single transaction. If a space holds 3 vehicles, a 4th overlapping request cannot be accepted.
          </p>
        </details>

        <details className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-4">
          <summary className="font-semibold text-sm text-[#1B1C1A] cursor-pointer">
            What happens when an owner edits an approved listing?
          </summary>
          <p className="text-sm text-[#57423A] mt-2 leading-relaxed">
            If an owner changes price per hour, area, or vehicle capacity on an approved listing, it automatically returns to Pending Review and is hidden from public search until an admin re-approves it.
          </p>
        </details>

        <div className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-5 flex flex-col gap-1.5 mt-2">
          <h3 className="font-display text-base font-semibold text-[#1B1C1A]">
            Need help or want to report an issue?
          </h3>
          <p className="text-sm text-[#57423A]">Reach our Nashik volunteer operations desk:</p>
          <p className="font-mono text-sm font-medium text-[#943400]">
            support@kumbhpark.in · +91 253 240 2027
          </p>
        </div>
      </section>
    </div>
  );
};
