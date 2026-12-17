import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  IndianRupee,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { ListingCard } from '../components/ListingCard';
import { useKumbhPark } from '../services/kumbhparkStore';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const { areas, events, getPublicListings, currentUser, loading } = useKumbhPark();
  const [areaInput, setAreaInput] = useState('');
  const [dateInput, setDateInput] = useState('2027-08-14');
  const [startTimeInput, setStartTimeInput] = useState('07:00');
  const [endTimeInput, setEndTimeInput] = useState('13:00');
  const [vehicleInput, setVehicleInput] = useState<
    'all' | 'two_wheeler' | 'car' | 'suv' | 'tempo' | 'bus'
  >('all');

  const featuredListings = getPublicListings().slice(0, 6);
  const quickAreas = areas.filter((a) => a.active).slice(0, 8);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate({
      name: 'search',
      area: areaInput.trim() || undefined,
      date: dateInput || undefined,
      startTime: startTimeInput || undefined,
      endTime: endTimeInput || undefined,
      vehicle: vehicleInput,
    });
  };

  const handlePartnerCta = () => {
    if (currentUser?.role === 'owner') {
      onNavigate({ name: 'owner' });
    } else {
      onNavigate({ name: 'auth', mode: 'register' });
    }
  };

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="bg-gradient-to-b from-[#F8FAFC] to-white border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16 flex flex-col gap-8">
          <div className="max-w-3xl flex flex-col gap-4">
            <div className="inline-flex flex-wrap items-center gap-2 self-start px-3 py-1 rounded-full bg-[#ECFDF5] border border-[#059669]/20 text-xs font-semibold text-[#065F46]">
              <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
              <span>Nashik–Trimbakeshwar Simhastha Kumbh 2027</span>
              <span className="text-[#EA580C]" aria-hidden="true">·</span>
              <span className="text-[#9A3412]">Verified Local Hosts</span>
            </div>

            <h1
              className="font-display font-bold text-[#0F172A] tracking-tight leading-[1.12]"
              style={{ fontSize: 'clamp(2rem, 4.2vw, 3.25rem)', textWrap: 'balance' }}
            >
              Parking Made Easy for Nashik Kumbh 2027.
            </h1>

            <p className="text-base sm:text-lg text-[#475569] max-w-2xl leading-relaxed">
              Discover verified private parking spaces, compare hourly rates and reserve your spot with confidence.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate({ name: 'search' })}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#059669] text-white hover:bg-[#047857] transition-colors text-sm font-semibold inline-flex items-center gap-2"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                Find Parking
              </button>
              <button
                type="button"
                onClick={handlePartnerCta}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#059669] hover:text-[#059669] transition-colors text-sm font-semibold inline-flex items-center gap-2"
              >
                List Your Parking Space
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 5-Field Search Card */}
          <search>
            <form
              onSubmit={handleSearchSubmit}
              aria-label="Search parking spaces"
              className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end"
            >
              <div className="sm:col-span-2 lg:col-span-3 flex flex-col gap-1.5">
                <label htmlFor="home-location" className="text-xs font-semibold text-[#0F172A]">
                  Location
                </label>
                <div className="relative flex items-center">
                  <MapPin
                    className="w-4 h-4 text-[#EA580C] absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="home-location"
                    name="area"
                    type="search"
                    list="nashik-areas-list"
                    value={areaInput}
                    onChange={(e) => setAreaInput(e.target.value)}
                    placeholder="Panchavati, Ramkund, Trimbak..."
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#059669] focus:outline-none"
                  />
                  <datalist id="nashik-areas-list">
                    {areas.map((a) => (
                      <option key={a.id} value={a.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="lg:col-span-2 flex flex-col gap-1.5">
                <label htmlFor="home-date" className="text-xs font-semibold text-[#0F172A]">
                  Arrival date
                </label>
                <div className="relative flex items-center">
                  <Calendar
                    className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="home-date"
                    name="date"
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full min-h-[44px] pl-9 pr-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                  />
                </div>
              </div>

              <div className="lg:col-span-2 flex flex-col gap-1.5">
                <label htmlFor="home-start" className="text-xs font-semibold text-[#0F172A]">
                  Arrival time
                </label>
                <div className="relative flex items-center">
                  <Clock
                    className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="home-start"
                    name="startTime"
                    type="time"
                    value={startTimeInput}
                    onChange={(e) => setStartTimeInput(e.target.value)}
                    className="w-full min-h-[44px] pl-9 pr-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                  />
                </div>
              </div>

              <div className="lg:col-span-2 flex flex-col gap-1.5">
                <label htmlFor="home-end" className="text-xs font-semibold text-[#0F172A]">
                  Departure time
                </label>
                <div className="relative flex items-center">
                  <Clock
                    className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="home-end"
                    name="endTime"
                    type="time"
                    value={endTimeInput}
                    onChange={(e) => setEndTimeInput(e.target.value)}
                    className="w-full min-h-[44px] pl-9 pr-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                  />
                </div>
              </div>

              <div className="lg:col-span-2 flex flex-col gap-1.5">
                <label htmlFor="home-vehicle" className="text-xs font-semibold text-[#0F172A]">
                  Vehicle type
                </label>
                <div className="relative flex items-center">
                  <Car
                    className="w-4 h-4 text-[#64748B] absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  />
                  <select
                    id="home-vehicle"
                    name="vehicle"
                    value={vehicleInput}
                    onChange={(e) =>
                      setVehicleInput(
                        e.target.value as 'all' | 'two_wheeler' | 'car' | 'suv' | 'tempo' | 'bus'
                      )
                    }
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
                  >
                    <option value="all">All Vehicles</option>
                    <option value="two_wheeler">Two-wheeler</option>
                    <option value="car">Car</option>
                    <option value="suv">SUV</option>
                    <option value="tempo">Tempo</option>
                    <option value="bus">Bus (where permitted)</option>
                  </select>
                </div>
              </div>

              <div className="sm:col-span-2 lg:col-span-1">
                <button
                  type="submit"
                  aria-label="Find Parking"
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#059669] text-white hover:bg-[#047857] transition-colors text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="lg:sr-only">Find Parking</span>
                </button>
              </div>
            </form>
          </search>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 flex flex-col gap-16">
        {/* Popular Locations */}
        <section className="flex flex-col gap-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                Popular Locations
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Explore parking zones across Nashik and Trimbakeshwar corridors.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'search' })}
              className="text-sm font-semibold text-[#059669] hover:underline whitespace-nowrap"
            >
              View all areas →
            </button>
          </div>

          {quickAreas.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 text-sm text-[#475569]">
              Loading Nashik parking localities...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {quickAreas.map((area) => (
                <button
                  key={area.id}
                  type="button"
                  onClick={() => onNavigate({ name: 'search', area: area.name })}
                  className="group text-left p-4 rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#059669] hover:shadow-sm transition-all flex flex-col gap-1"
                >
                  <span className="inline-flex items-center justify-between gap-2 font-display text-base font-semibold text-[#0F172A] group-hover:text-[#059669]">
                    {area.name}
                    <MapPin className="w-4 h-4 text-[#EA580C] shrink-0" aria-hidden="true" />
                  </span>
                  <span className="text-xs text-[#475569] line-clamp-2">{area.zoneNote}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Featured Parking Spaces */}
        <section className="flex flex-col gap-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                Featured Parking Spaces
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Live, admin-moderated listings from verified Nashik hosts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'search' })}
              className="text-sm font-semibold text-[#059669] hover:underline whitespace-nowrap"
            >
              Browse all spaces →
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-56 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] animate-pulse"
                />
              ))}
            </div>
          ) : featuredListings.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center">
              <p className="text-sm font-semibold text-[#0F172A]">No approved listings yet</p>
              <p className="text-sm text-[#475569] mt-1">
                Check back shortly or list your own driveway or compound to host visitors.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {featuredListings.map((listing) => (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                  onSelect={(id) => onNavigate({ name: 'listing', id })}
                />
              ))}
            </div>
          )}
        </section>

        {/* How It Works */}
        <section className="rounded-3xl bg-[#F8FAFC] border border-[#E2E8F0] p-6 sm:p-10 flex flex-col gap-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <span className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
                Simple 3-Step Process
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-1">
                How It Works
              </h2>
              <p className="text-sm text-[#475569] mt-1.5">
                Reserve private parking near Nashik Ghats before traffic diversions begin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'how-it-works' })}
              className="text-sm font-semibold text-[#059669] hover:underline"
            >
              Read full guide →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#ECFDF5] text-[#059669] font-mono text-sm font-bold inline-flex items-center justify-center">
                01
              </span>
              <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                Search by locality &amp; time
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Choose your Nashik or Trimbak Road zone, arrival window, and vehicle category to see real slot capacity.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#ECFDF5] text-[#059669] font-mono text-sm font-bold inline-flex items-center justify-center">
                02
              </span>
              <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                Reserve your spot
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Submit a booking request with your vehicle number. Overlapping capacity is locked transactionally to prevent double-booking.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 flex flex-col gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#ECFDF5] text-[#059669] font-mono text-sm font-bold inline-flex items-center justify-center">
                03
              </span>
              <h3 className="font-display text-lg font-semibold text-[#0F172A]">
                Park with confidence
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Receive your KP-2027 booking reference and host contact details once accepted, then park smoothly on arrival.
              </p>
            </div>
          </div>
        </section>

        {/* Benefits for Visitors + Safety & Verification */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 flex flex-col gap-5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#059669]">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              Benefits for Visitors
            </div>
            <h2 className="font-display text-2xl font-bold text-[#0F172A]">
              Arrive stress-free during peak snan days
            </h2>
            <ul className="flex flex-col gap-3.5 text-sm text-[#475569]">
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Transparent hourly rates shown upfront before you request a slot.</span>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Transactional capacity checks ensure no two vehicles are promised the same spot.</span>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Easy cancellation from your Visitor Dashboard if your travel plans change.</span>
              </li>
            </ul>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 flex flex-col gap-5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#EA580C]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              Safety &amp; Verification
            </div>
            <h2 className="font-display text-2xl font-bold text-[#0F172A]">
              Privacy-first and admin moderated
            </h2>
            <ul className="flex flex-col gap-3.5 text-sm text-[#475569]">
              <li className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Exact addresses and host phone numbers stay private until a booking is accepted.</span>
              </li>
              <li className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Every listing is reviewed by moderators, and material edits trigger re-review.</span>
              </li>
              <li className="flex items-start gap-3">
                <IndianRupee className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Clear distinction between verified private spaces and authority-approved zones.</span>
              </li>
            </ul>
          </div>
        </section>

        {/* Live Kumbh Mela 2027 Events & Parking Advisories */}
        {events.length > 0 && (
          <section aria-labelledby="kumbh-events-heading" className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
                  Official Mela Calendar
                </span>
                <h2
                  id="kumbh-events-heading"
                  className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-0.5"
                >
                  Upcoming Snan &amp; Traffic Advisories
                </h2>
              </div>
              <span className="text-xs text-[#64748B]">
                Plan your arrival before peak ghat restrictions take effect
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {events.slice(0, 4).map((ev) => (
                <article
                  key={ev.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-5 flex flex-col gap-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      {ev.date} · {ev.startTime}–{ev.endTime}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]">
                      {ev.locationArea} · {ev.expectedCrowdLevel} crowd
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-[#0F172A]">{ev.title}</h3>
                  <p className="text-xs text-[#475569] leading-relaxed">{ev.parkingAdvisory}</p>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'search',
                        area: ev.locationArea,
                        date: ev.date,
                        startTime: ev.startTime,
                      })
                    }
                    className="self-start inline-flex items-center gap-1 text-xs font-semibold text-[#059669] hover:underline mt-1"
                  >
                    Find parking for {ev.locationArea}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Earn Money From Your Unused Space */}
        <section className="rounded-3xl bg-[#0F172A] text-white p-7 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl flex flex-col gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#34D399]">
              <Wallet className="w-4 h-4" aria-hidden="true" />
              Become a Parking Partner
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              Earn Money From Your Unused Space
            </h2>
            <p className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed">
              Have a residential driveway, gated compound, or commercial courtyard in Nashik or Trimbakeshwar? Set your hourly rate, vehicle capacity, and availability.
            </p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePartnerCta}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#059669] text-white hover:bg-[#047857] transition-colors text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
            >
              List Your Parking Space
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* FAQ */}
        <section className="flex flex-col gap-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
              Frequently Asked Questions
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'contact' })}
              className="text-sm font-semibold text-[#059669] hover:underline"
            >
              Need more help? Contact support →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <details className="bg-white rounded-2xl border border-[#E2E8F0] p-5" open>
              <summary className="font-semibold text-sm text-[#0F172A] cursor-pointer">
                How do I know my parking spot is reserved?
              </summary>
              <p className="text-sm text-[#475569] mt-2.5 leading-relaxed">
                Once the property owner accepts your request, your booking status changes to Accepted on your dashboard with a unique reference ID (e.g. KP-2027-XXXX) and host contact details.
              </p>
            </details>

            <details className="bg-white rounded-2xl border border-[#E2E8F0] p-5">
              <summary className="font-semibold text-sm text-[#0F172A] cursor-pointer">
                How does KumbhPark prevent double-booking?
              </summary>
              <p className="text-sm text-[#475569] mt-2.5 leading-relaxed">
                Every booking checks overlapping time windows against the space’s total capacity inside an atomic database transaction.
              </p>
            </details>

            <details className="bg-white rounded-2xl border border-[#E2E8F0] p-5">
              <summary className="font-semibold text-sm text-[#0F172A] cursor-pointer">
                Can I cancel if my Kumbh travel schedule changes?
              </summary>
              <p className="text-sm text-[#475569] mt-2.5 leading-relaxed">
                Yes. Open My Bookings on your Visitor Dashboard to cancel any future pending or accepted booking and release the slot immediately.
              </p>
            </details>

            <details className="bg-white rounded-2xl border border-[#E2E8F0] p-5">
              <summary className="font-semibold text-sm text-[#0F172A] cursor-pointer">
                Who can list a parking space on KumbhPark?
              </summary>
              <p className="text-sm text-[#475569] mt-2.5 leading-relaxed">
                Any Nashik or Trimbakeshwar resident or property owner with an authorised driveway, compound, or lot can register as a Parking Owner and submit a listing for review.
              </p>
            </details>
          </div>
        </section>
      </div>
    </div>
  );
};
