import React, { useState } from 'react';
import { Home, MapPin, Search, ShieldCheck } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { ListingCard } from '../components/ListingCard';
import { useKumbhPark } from '../services/kumbhparkStore';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const { areas, getPublicListings, currentUser } = useKumbhPark();
  const [areaInput, setAreaInput] = useState('');
  const [vehicleInput, setVehicleInput] = useState<'all' | 'car' | 'bike'>('all');
  const [maxPriceInput, setMaxPriceInput] = useState('');

  const featuredListings = getPublicListings().slice(0, 6);
  const quickAreas = areas.filter((a) => a.active).slice(0, 7);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onNavigate({
      name: 'search',
      area: areaInput.trim() || undefined,
      vehicle: vehicleInput,
      maxPrice: maxPriceInput.trim() || undefined,
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col gap-12">
      {/* Hero & Horizontal Search Bar */}
      <section className="flex flex-col gap-6">
        <div className="max-w-3xl flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#1D6A51]">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Nashik Kumbh Mela 2027</span>
            <span aria-hidden="true">·</span>
            <span>Free community parking</span>
            <span aria-hidden="true">·</span>
            <span>Admin moderated</span>
          </div>

          <h1
            className="font-display font-bold text-[#1B1C1A] tracking-tight leading-[1.12]"
            style={{ fontSize: 'clamp(2rem, 4vw, 3rem)', textWrap: 'balance' }}
          >
            Find trusted private parking near Nashik Ghats
          </h1>

          <p className="text-base sm:text-lg text-[#57423A] max-w-prose leading-relaxed">
            Request verified residential driveways and compounds before you drive into Nashik. Zero platform fees — settle agreed hourly rates directly with the host on arrival.
          </p>
        </div>

        {/* 4-Column Search Bar */}
        <form
          onSubmit={handleSearchSubmit}
          className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
        >
          <label className="md:col-span-5 flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#1B1C1A]">Nashik area or landmark</span>
            <div className="relative flex items-center">
              <MapPin
                className="w-4 h-4 text-[#8A7269] absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                list="nashik-areas-list"
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                placeholder="Panchavati, Ramkund, Tapovan..."
                className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A] placeholder:text-[#8A7269] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
              />
              <datalist id="nashik-areas-list">
                {areas.map((a) => (
                  <option key={a.id} value={a.name} />
                ))}
              </datalist>
            </div>
          </label>

          <label className="md:col-span-3 flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#1B1C1A]">Vehicle type</span>
            <select
              value={vehicleInput}
              onChange={(e) => setVehicleInput(e.target.value as 'all' | 'car' | 'bike')}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
            >
              <option value="all">Car &amp; Bike</option>
              <option value="car">Car</option>
              <option value="bike">Bike / Scooter</option>
            </select>
          </label>

          <label className="md:col-span-2 flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#1B1C1A]">Max ₹/hr</span>
            <input
              type="number"
              min={1}
              step={5}
              value={maxPriceInput}
              onChange={(e) => setMaxPriceInput(e.target.value)}
              placeholder="60"
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm font-mono tabular-nums text-[#1B1C1A] placeholder:text-[#8A7269] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
            />
          </label>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full min-h-[44px] px-4 py-2 rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] transition-colors text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Search</span>
            </button>
          </div>
        </form>

        {/* Quick Area Filter Buttons */}
        <div className="flex flex-wrap items-center gap-2" aria-label="Popular Nashik areas">
          <span className="text-xs font-semibold text-[#57423A] mr-1">Popular areas:</span>
          {quickAreas.map((area) => (
            <button
              key={area.id}
              type="button"
              onClick={() => onNavigate({ name: 'search', area: area.name })}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#F5F3F0] border border-[#DEC0B6] text-xs font-semibold text-[#1B1C1A] hover:bg-[#FBDCD1]/50 hover:border-[#943400] transition-colors whitespace-nowrap"
            >
              {area.name}
            </button>
          ))}
        </div>
      </section>

      {/* Featured Approved Listings */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1B1C1A]">
            Featured approved spaces
          </h2>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'search' })}
            className="text-sm font-semibold text-[#943400] hover:underline whitespace-nowrap"
          >
            Browse all listings →
          </button>
        </div>

        {featuredListings.length === 0 ? (
          <div className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-8 text-center flex flex-col items-center gap-3">
            <p className="text-base font-semibold text-[#1B1C1A]">No approved listings are currently available</p>
            <p className="text-sm text-[#57423A]">
              Check back shortly as Nashik hosts onboard spaces for Kumbh Mela 2027.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
            {featuredListings.map((space) => (
              <ListingCard
                key={space.id}
                listing={space}
                onSelect={(id) => onNavigate({ name: 'listing', id })}
              />
            ))}
          </div>
        )}
      </section>

      {/* Host CTA Banner */}
      <section className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#FBDCD1] text-[#943400] inline-flex items-center justify-center shrink-0">
            <Home className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="font-display text-xl font-semibold text-[#1B1C1A]">
              Have a driveway, shop front, or plot in Nashik?
            </h2>
            <p className="text-sm text-[#57423A] max-w-2xl leading-relaxed">
              List your unused space for free. Every listing is screened by an admin, exact street addresses stay hidden until you accept a request, and overlapping slots are automatically blocked.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            currentUser?.role === 'owner'
              ? onNavigate({ name: 'listing-form' })
              : onNavigate({ name: 'auth', mode: 'register' })
          }
          className="shrink-0 min-h-[44px] px-6 py-2.5 rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] transition-colors text-sm font-semibold whitespace-nowrap"
        >
          List your space
        </button>
      </section>
    </div>
  );
};
