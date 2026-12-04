import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, SearchX } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { ListingCard } from '../components/ListingCard';
import { useKumbhPark } from '../services/kumbhparkStore';

interface SearchPageProps {
  initialArea?: string;
  initialVehicle?: 'all' | 'car' | 'bike';
  initialMaxPrice?: string;
  onNavigate: (route: AppRoute) => void;
}

const PAGE_SIZE = 20;

export const SearchPage: React.FC<SearchPageProps> = ({
  initialArea = '',
  initialVehicle = 'all',
  initialMaxPrice = '',
  onNavigate,
}) => {
  const { areas, searchPublicListings, fetchSearchResults } = useKumbhPark();

  const [area, setArea] = useState(initialArea);
  const [vehicle, setVehicle] = useState<'all' | 'car' | 'bike'>(initialVehicle);
  const [maxPrice, setMaxPrice] = useState(initialMaxPrice);
  const [sortBy, setSortBy] = useState<'price' | 'newest'>('price');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [hideUnavailableWindow, setHideUnavailableWindow] = useState(false);
  const [page, setPage] = useState(1);
  const [apiSearch, setApiSearch] = useState<{
    results: ReturnType<typeof searchPublicListings>['results'];
    totalPages: number;
    total: number;
    priceWarning: string | null;
  } | null>(null);

  useEffect(() => {
    setArea(initialArea);
    setVehicle(initialVehicle);
    setMaxPrice(initialMaxPrice);
    setPage(1);
  }, [initialArea, initialVehicle, initialMaxPrice]);

  useEffect(() => {
    let active = true;
    fetchSearchResults({
      area,
      vehicle,
      maxPrice,
      sort: sortBy,
      date: date || undefined,
      startTime: startTime || undefined,
      endTime: endTime || undefined,
      hideUnavailable: hideUnavailableWindow,
      page,
      limit: PAGE_SIZE,
    }).then((res) => {
      if (active) setApiSearch(res);
    });
    return () => {
      active = false;
    };
  }, [fetchSearchResults, area, vehicle, maxPrice, sortBy, date, startTime, endTime, hideUnavailableWindow, page]);

  const fallback = useMemo(() => {
    return searchPublicListings({
      area,
      vehicle,
      maxPrice,
      sort: sortBy,
      date: date || undefined,
      startTime: startTime || undefined,
      endTime: endTime || undefined,
    });
  }, [searchPublicListings, area, vehicle, maxPrice, sortBy, date, startTime, endTime]);

  const priceWarning = apiSearch ? apiSearch.priceWarning : fallback.priceWarning;
  const displayedResults = apiSearch ? apiSearch.results : fallback.results;
  const totalPages = apiSearch
    ? apiSearch.totalPages
    : Math.max(1, Math.ceil(displayedResults.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = apiSearch
    ? apiSearch.results
    : displayedResults.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const resetFilters = () => {
    setArea('');
    setVehicle('all');
    setMaxPrice('');
    setSortBy('price');
    setDate('');
    setStartTime('');
    setEndTime('');
    setHideUnavailableWindow(false);
    setPage(1);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Sticky Filter Sidebar */}
      <aside className="lg:col-span-4 bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-5 flex flex-col gap-4 lg:sticky lg:top-20">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-lg font-semibold text-[#1B1C1A]">Filter spaces</h1>
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-semibold text-[#943400] hover:underline"
          >
            Reset
          </button>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[#1B1C1A]">Managed Nashik area</span>
          <select
            value={areas.some((a) => a.name.toLowerCase() === area.trim().toLowerCase()) ? area : ''}
            onChange={(e) => {
              setArea(e.target.value);
              setPage(1);
            }}
            className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
          >
            <option value="">All Nashik areas</option>
            {areas
              .filter((a) => a.active)
              .map((a) => (
                <option key={a.id} value={a.name}>
                  {a.name}
                </option>
              ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[#1B1C1A]">Keyword or landmark</span>
          <input
            type="search"
            value={area}
            onChange={(e) => {
              setArea(e.target.value);
              setPage(1);
            }}
            placeholder="e.g. Ramkund, Kalaram, Sadhugram..."
            className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A] placeholder:text-[#8A7269] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[#1B1C1A]">Vehicle type</span>
          <select
            value={vehicle}
            onChange={(e) => {
              setVehicle(e.target.value as 'all' | 'car' | 'bike');
              setPage(1);
            }}
            className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
          >
            <option value="all">Car &amp; Bike</option>
            <option value="car">Car</option>
            <option value="bike">Bike / Scooter</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[#1B1C1A]">Maximum hourly price (₹)</span>
          <input
            type="text"
            inputMode="numeric"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            placeholder="e.g. 60"
            className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm font-mono tabular-nums text-[#1B1C1A] placeholder:text-[#8A7269] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
          />
        </label>

        {priceWarning && (
          <div
            role="alert"
            className="rounded-lg bg-[#FFE8CC] text-[#5C3000] p-3 text-xs font-medium flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{priceWarning}</span>
          </div>
        )}

        <div className="pt-3 border-t border-[#EAE8E5] flex flex-col gap-3">
          <span className="text-xs font-semibold text-[#1B1C1A]">Check time-window availability (optional)</span>
          <input
            type="date"
            aria-label="Availability date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-xs font-mono text-[#1B1C1A]"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="time"
              aria-label="Window start time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-xs font-mono text-[#1B1C1A]"
            />
            <input
              type="time"
              aria-label="Window end time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-xs font-mono text-[#1B1C1A]"
            />
          </div>
          {date && startTime && endTime && (
            <label className="flex items-center gap-2 text-xs text-[#57423A] cursor-pointer">
              <input
                type="checkbox"
                checked={hideUnavailableWindow}
                onChange={(e) => setHideUnavailableWindow(e.target.checked)}
                className="rounded border-[#DEC0B6] text-[#943400] focus:ring-[#943400]"
              />
              <span>Hide full spaces for this window</span>
            </label>
          )}
        </div>

        <label className="flex flex-col gap-1.5 pt-3 border-t border-[#EAE8E5]">
          <span className="text-xs font-semibold text-[#1B1C1A]">Sort results</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'price' | 'newest')}
            className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#FFFFFF] border border-[#DEC0B6] text-sm text-[#1B1C1A] focus:border-[#943400] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#943400]"
          >
            <option value="price">Price: Low to High</option>
            <option value="newest">Newest approved</option>
          </select>
        </label>
      </aside>

      {/* Right Results Grid */}
      <section className="lg:col-span-8 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-base font-semibold text-[#1B1C1A] tabular-nums">
            {displayedResults.length} approved {displayedResults.length === 1 ? 'space' : 'spaces'} found
          </p>
          <span className="text-xs font-semibold text-[#1D6A51]">
            Offline cash or UPI on arrival
          </span>
        </div>

        {paginated.length === 0 ? (
          <div className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-10 text-center flex flex-col items-center gap-3">
            <SearchX className="w-10 h-10 text-[#8A7269]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#1B1C1A]">
              No matching parking found
            </h2>
            <p className="text-sm text-[#57423A] max-w-md">
              Try clearing your area text, switching vehicle type to Car &amp; Bike, or raising your maximum hourly price.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-1 min-h-[44px] px-6 py-2 rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] text-sm font-semibold"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
            {paginated.map((space) => (
              <ListingCard
                key={space.id}
                listing={space}
                windowAvailable={space.windowAvailable}
                onSelect={(id) => onNavigate({ name: 'listing', id })}
              />
            ))}
          </div>
        )}

        {/* Pagination (FR-SRCH-05: up to 20 per page) */}
        {totalPages > 1 && (
          <nav className="flex items-center justify-between pt-4 border-t border-[#EAE8E5]" aria-label="Search pagination">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[40px] px-4 rounded-lg border border-[#DEC0B6] bg-[#FFFFFF] text-xs font-semibold text-[#1B1C1A] disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs font-medium text-[#57423A] tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[40px] px-4 rounded-lg border border-[#DEC0B6] bg-[#FFFFFF] text-xs font-semibold text-[#1B1C1A] disabled:opacity-40"
            >
              Next
            </button>
          </nav>
        )}
      </section>
    </div>
  );
};
