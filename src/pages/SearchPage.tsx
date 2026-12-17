import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  List,
  Map as MapIcon,
  SearchX,
  ShieldCheck,
} from 'lucide-react';
import { InteractiveParkingMap } from '../components/InteractiveParkingMap';
import { AppRoute } from '../components/Layout';
import { ListingCard } from '../components/ListingCard';
import { useKumbhPark } from '../services/kumbhparkStore';
import { formatINR, formatVehicleType } from '../utils/formatters';

interface SearchPageProps {
  initialArea?: string;
  initialDate?: string;
  initialStartTime?: string;
  initialEndTime?: string;
  initialVehicle?: 'all' | 'two_wheeler' | 'car' | 'suv' | 'tempo' | 'bus' | 'bike';
  initialMaxPrice?: string;
  onNavigate: (route: AppRoute) => void;
}

const PAGE_SIZE = 20;

const FACILITY_FILTERS = [
  { id: 'covered', label: 'Covered' },
  { id: 'cctv', label: 'CCTV' },
  { id: 'securityGuard', label: 'Security Guard' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'drinkingWater', label: 'Drinking Water' },
  { id: 'toilet', label: 'Toilet' },
  { id: 'evCharging', label: 'EV Charging' },
] as const;

export const SearchPage: React.FC<SearchPageProps> = ({
  initialArea = '',
  initialDate = '',
  initialStartTime = '',
  initialEndTime = '',
  initialVehicle = 'all',
  initialMaxPrice = '',
  onNavigate,
}) => {
  const { areas, searchPublicListings, fetchSearchResults } = useKumbhPark();

  const [area, setArea] = useState(initialArea);
  const [vehicle, setVehicle] = useState<string>(
    initialVehicle === 'bike' ? 'two_wheeler' : initialVehicle
  );
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState(initialMaxPrice);
  const [sortBy, setSortBy] = useState<string>('price');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState(initialStartTime);
  const [endTime, setEndTime] = useState(initialEndTime);
  const [hideUnavailableWindow, setHideUnavailableWindow] = useState(false);
  const [selectedFacilities, setSelectedFacilities] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [selectedMapId, setSelectedMapId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [searching, setSearching] = useState(true);
  const [apiSearch, setApiSearch] = useState<{
    results: ReturnType<typeof searchPublicListings>['results'];
    totalPages: number;
    total: number;
    priceWarning: string | null;
  } | null>(null);

  useEffect(() => {
    setArea(initialArea);
    setDate(initialDate);
    setStartTime(initialStartTime);
    setEndTime(initialEndTime);
    setVehicle(initialVehicle === 'bike' ? 'two_wheeler' : initialVehicle);
    setMaxPrice(initialMaxPrice);
    setPage(1);
  }, [initialArea, initialDate, initialStartTime, initialEndTime, initialVehicle, initialMaxPrice]);

  useEffect(() => {
    let active = true;
    setSearching(true);
    fetchSearchResults({
      area,
      vehicle,
      minPrice: minPrice || undefined,
      maxPrice,
      facilities: selectedFacilities,
      verifiedOnly,
      sort: sortBy,
      date: date || undefined,
      startTime: startTime || undefined,
      endTime: endTime || undefined,
      hideUnavailable: hideUnavailableWindow,
      page,
      limit: PAGE_SIZE,
    })
      .then((res) => {
        if (active) setApiSearch(res);
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [fetchSearchResults, area, vehicle, minPrice, maxPrice, selectedFacilities, verifiedOnly, sortBy, date, startTime, endTime, hideUnavailableWindow, page]);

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
  const totalCount = apiSearch ? apiSearch.total : displayedResults.length;
  const totalPages = apiSearch
    ? apiSearch.totalPages
    : Math.max(1, Math.ceil(displayedResults.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = apiSearch
    ? apiSearch.results
    : displayedResults.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const mappedListings = useMemo(
    () => paginated.filter((s) => Boolean(s.approxCoords)),
    [paginated]
  );

  const activeMapListing = useMemo(() => {
    if (selectedMapId) {
      const found = mappedListings.find((s) => s.id === selectedMapId);
      if (found) return found;
    }
    return mappedListings[0] || null;
  }, [mappedListings, selectedMapId]);

  const toggleFacility = (id: string) => {
    setSelectedFacilities((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setPage(1);
  };

  const resetFilters = () => {
    setArea('');
    setVehicle('all');
    setMinPrice('');
    setMaxPrice('');
    setVerifiedOnly(false);
    setSortBy('price');
    setDate('');
    setStartTime('');
    setEndTime('');
    setHideUnavailableWindow(false);
    setSelectedFacilities([]);
    setPage(1);
  };

  const hasValidWindow = Boolean(date && startTime && endTime && endTime > startTime);
  const invalidWindowHint =
    date && startTime && endTime && endTime <= startTime
      ? 'Departure time must be after arrival time.'
      : null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Sticky Filter Sidebar */}
      <aside className="lg:col-span-4 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 flex flex-col gap-4 lg:sticky lg:top-20">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-lg font-bold text-[#0F172A]">Find Parking</h1>
          <button
            type="button"
            onClick={resetFilters}
            className="text-xs font-semibold text-[#059669] hover:underline"
          >
            Reset all
          </button>
        </div>

        <search className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="search-area-select" className="text-xs font-semibold text-[#0F172A]">
              Nashik / Trimbak locality
            </label>
            <select
              id="search-area-select"
              value={areas.some((a) => a.name.toLowerCase() === area.trim().toLowerCase()) ? area : ''}
              onChange={(e) => {
                setArea(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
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
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="search-keyword" className="text-xs font-semibold text-[#0F172A]">
              Keyword or landmark
            </label>
            <input
              id="search-keyword"
              type="search"
              value={area}
              onChange={(e) => {
                setArea(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. Ramkund, Kalaram, Sadhugram..."
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#059669] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="search-vehicle" className="text-xs font-semibold text-[#0F172A]">
                Vehicle type
              </label>
              <select
                id="search-vehicle"
                value={vehicle}
                onChange={(e) => {
                  setVehicle(e.target.value);
                  setPage(1);
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
              >
                <option value="all">All Vehicles</option>
                <option value="two_wheeler">Two-wheeler</option>
                <option value="car">Car</option>
                <option value="suv">SUV</option>
                <option value="tempo">Tempo</option>
                <option value="bus">Bus (where permitted)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="search-min-price" className="text-xs font-semibold text-[#0F172A]">
                  Min ₹/hr
                </label>
                <input
                  id="search-min-price"
                  type="text"
                  inputMode="numeric"
                  value={minPrice}
                  onChange={(e) => {
                    setMinPrice(e.target.value);
                    setPage(1);
                  }}
                  placeholder="10"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#059669] focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="search-max-price" className="text-xs font-semibold text-[#0F172A]">
                  Max ₹/hr
                </label>
                <input
                  id="search-max-price"
                  type="text"
                  inputMode="numeric"
                  value={maxPrice}
                  onChange={(e) => {
                    setMaxPrice(e.target.value);
                    setPage(1);
                  }}
                  placeholder="100"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono tabular-nums text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#059669] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {priceWarning && (
            <div
              role="alert"
              className="rounded-xl bg-[#FFF7ED] text-[#9A3412] border border-[#EA580C]/20 p-3 text-xs font-medium flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{priceWarning}</span>
            </div>
          )}

          {/* Facilities */}
          <fieldset className="pt-3 border-t border-[#E2E8F0] flex flex-col gap-2">
            <legend className="text-xs font-semibold text-[#0F172A] mb-1">
              Facilities (keyword match)
            </legend>
            <div className="flex flex-wrap gap-2">
              {FACILITY_FILTERS.map((facility) => {
                const active = selectedFacilities.includes(facility.id);
                return (
                  <button
                    key={facility.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleFacility(facility.id)}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#059669] text-white border-[#059669]'
                        : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:border-[#059669]'
                    }`}
                  >
                    {facility.label}
                  </button>
                );
              })}
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => {
                  setVerifiedOnly(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-[#CBD5E1] text-[#059669] focus:ring-[#059669]"
              />
              <span>Verified properties only</span>
            </label>
          </fieldset>

          {/* Time-window availability */}
          <div className="pt-3 border-t border-[#E2E8F0] flex flex-col gap-2.5">
            <span className="text-xs font-semibold text-[#0F172A]">
              Check time-window availability
            </span>
            <input
              type="date"
              aria-label="Availability date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-mono text-[#0F172A]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                aria-label="Window start time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-mono text-[#0F172A]"
              />
              <input
                type="time"
                aria-label="Window end time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-mono text-[#0F172A]"
              />
            </div>
            {invalidWindowHint && (
              <p className="text-xs font-medium text-[#DC2626]" role="alert">
                {invalidWindowHint}
              </p>
            )}
            {hasValidWindow && (
              <label className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hideUnavailableWindow}
                  onChange={(e) => setHideUnavailableWindow(e.target.checked)}
                  className="rounded border-[#CBD5E1] text-[#059669] focus:ring-[#059669]"
                />
                <span>Hide full spaces for this window</span>
              </label>
            )}
          </div>

          <div className="flex flex-col gap-1.5 pt-3 border-t border-[#E2E8F0]">
            <label htmlFor="search-sort" className="text-xs font-semibold text-[#0F172A]">
              Sort results
            </label>
            <select
              id="search-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A] focus:bg-white focus:border-[#059669] focus:outline-none"
            >
              <option value="price">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="distance">Nearest to destination</option>
              <option value="availability">Availability: Most spots</option>
              <option value="newest">Newest verified</option>
            </select>
          </div>
        </search>
      </aside>

      {/* Right Results Area */}
      <section className="lg:col-span-8 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] px-4 py-3">
          <div>
            <p className="text-sm sm:text-base font-bold text-[#0F172A] tabular-nums">
              {searching
                ? 'Searching verified parking spaces...'
                : `${totalCount} verified ${totalCount === 1 ? 'space' : 'spaces'} found`}
            </p>
            <p className="text-xs text-[#475569]">
              {date && startTime && endTime
                ? `Showing real-time capacity for ${date} (${startTime}–${endTime})`
                : 'Select arrival date & times to check slot availability'}
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-white border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <List className="w-4 h-4" aria-hidden="true" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              aria-pressed={viewMode === 'map'}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                viewMode === 'map'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <MapIcon className="w-4 h-4" aria-hidden="true" />
              Map
            </button>
          </div>
        </div>

        {searching && !apiSearch ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-56 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] animate-pulse"
              />
            ))}
          </div>
        ) : paginated.length === 0 ? (
          <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-10 text-center flex flex-col items-center gap-3">
            <SearchX className="w-10 h-10 text-[#64748B]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              No matching parking found
            </h2>
            <p className="text-sm text-[#475569] max-w-md">
              Try clearing your area text, removing facility filters, or raising your maximum hourly rate.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-1 min-h-[44px] px-6 py-2 rounded-xl bg-[#059669] text-white hover:bg-[#047857] text-sm font-semibold"
            >
              Reset filters
            </button>
          </div>
        ) : viewMode === 'map' ? (
          <div className="flex flex-col gap-4">
            <InteractiveParkingMap
              listings={paginated}
              selectedId={activeMapListing?.id}
              onSelectMarker={(id) => setSelectedMapId(id)}
              onViewListing={(id) => onNavigate({ name: 'listing', id })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {paginated.map((space) => {
                const isSelected = activeMapListing?.id === space.id;
                return (
                  <div
                    key={space.id}
                    className={`rounded-2xl border p-4 bg-white flex flex-col justify-between gap-3 ${
                      isSelected ? 'border-[#059669] ring-1 ring-[#059669]' : 'border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-[#0F172A] truncate">
                          {space.title}
                        </h3>
                        <p className="text-xs text-[#475569] truncate">
                          {space.area} · {space.landmarkNote}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#059669] shrink-0">
                        {formatINR(space.pricePerHour)}/hr
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 text-[#065F46] font-medium">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" aria-hidden="true" />
                        {formatVehicleType(space.vehicleType)} · {space.capacity} spots
                      </span>
                      <div className="flex items-center gap-2">
                        {space.approxCoords && (
                          <button
                            type="button"
                            onClick={() => setSelectedMapId(space.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] text-[#0F172A] font-semibold hover:border-[#059669]"
                          >
                            Focus pin
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate({ name: 'listing', id: space.id })}
                          className="px-3 py-1.5 rounded-lg bg-[#059669] text-white font-semibold hover:bg-[#047857]"
                        >
                          View
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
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

        {totalPages > 1 && (
          <nav
            className="flex items-center justify-between pt-4 border-t border-[#E2E8F0]"
            aria-label="Search pagination"
          >
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[40px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] disabled:opacity-40"
            >
              Previous
            </button>
            <span className="text-xs font-medium text-[#475569] tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[40px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] disabled:opacity-40"
            >
              Next
            </button>
          </nav>
        )}
      </section>
    </div>
  );
};
