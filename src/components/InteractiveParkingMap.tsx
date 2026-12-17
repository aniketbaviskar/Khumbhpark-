import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  ExternalLink,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { PublicParkingProjection } from '../types';
import { formatINR, formatVehicleType } from '../utils/formatters';

interface InteractiveParkingMapProps {
  listings: Array<PublicParkingProjection & { windowAvailable?: boolean; remainingCapacity?: number }>;
  selectedId?: string | null;
  onSelectMarker?: (id: string) => void;
  onViewListing?: (id: string) => void;
}

const KEY_DESTINATIONS: Array<{ name: string; lat: number; lng: number }> = [
  { name: 'Ramkund Ghat', lat: 20.0084, lng: 73.7916 },
  { name: 'Panchavati', lat: 20.0063, lng: 73.7924 },
  { name: 'Tapovan Sadhugram', lat: 20.0012, lng: 73.8065 },
  { name: 'Dwarka Circle', lat: 19.9942, lng: 73.7985 },
  { name: 'College Road', lat: 20.0056, lng: 73.7615 },
  { name: 'Trimbakeshwar', lat: 19.9322, lng: 73.5306 },
];

const TILE_SIZE = 256;

function latLngToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clampedSin = Math.max(-0.9999, Math.min(0.9999, sinLat));
  const x = ((lng + 180) / 360) * scale;
  const y =
    (0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldPxToLatLng(x: number, y: number, zoom: number): { lat: number; lng: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

export const InteractiveParkingMap: React.FC<InteractiveParkingMapProps> = ({
  listings,
  selectedId,
  onSelectMarker,
  onViewListing,
}) => {
  const mappable = useMemo(
    () => listings.filter((l) => l.approxCoords && Number.isFinite(l.approxCoords.lat)),
    [listings]
  );

  const initialCenter = mappable[0]?.approxCoords ?? { lat: 20.005, lng: 73.788 };
  const [center, setCenter] = useState<{ lat: number; lng: number }>(initialCenter);
  const [zoom, setZoom] = useState<number>(13);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(
    selectedId || mappable[0]?.id || null
  );
  const dragRef = useRef<{ startX: number; startY: number; worldX: number; worldY: number } | null>(
    null
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 760,
    height: 360,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setViewportSize({ width: el.clientWidth, height: el.clientHeight });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (selectedId) {
      const target = mappable.find((l) => l.id === selectedId);
      if (target?.approxCoords) {
        setCenter(target.approxCoords);
      }
    }
  }, [selectedId, mappable]);

  const activeId = selectedId ?? internalSelectedId;
  const activeListing = useMemo(
    () => mappable.find((l) => l.id === activeId) || mappable[0] || null,
    [mappable, activeId]
  );

  const viewportW = viewportSize.width;
  const viewportH = viewportSize.height;
  const centerWorld = latLngToWorldPx(center.lat, center.lng, zoom);
  const topLeftX = centerWorld.x - viewportW / 2;
  const topLeftY = centerWorld.y - viewportH / 2;

  const tiles = useMemo(() => {
    const maxTile = Math.pow(2, zoom);
    const startTileX = Math.floor(topLeftX / TILE_SIZE);
    const endTileX = Math.floor((topLeftX + viewportW) / TILE_SIZE);
    const startTileY = Math.floor(topLeftY / TILE_SIZE);
    const endTileY = Math.floor((topLeftY + viewportH) / TILE_SIZE);

    const list: Array<{ key: string; url: string; left: number; top: number }> = [];
    for (let tx = startTileX; tx <= endTileX; tx++) {
      for (let ty = startTileY; ty <= endTileY; ty++) {
        if (ty < 0 || ty >= maxTile) continue;
        const wrappedX = ((tx % maxTile) + maxTile) % maxTile;
        list.push({
          key: `${zoom}-${tx}-${ty}`,
          url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
          left: tx * TILE_SIZE - topLeftX,
          top: ty * TILE_SIZE - topLeftY,
        });
      }
    }
    return list;
  }, [zoom, topLeftX, topLeftY]);

  const handleSelectPin = (listing: PublicParkingProjection) => {
    setInternalSelectedId(listing.id);
    onSelectMarker?.(listing.id);
    if (listing.approxCoords) {
      setCenter(listing.approxCoords);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      worldX: centerWorld.x,
      worldY: centerWorld.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const next = worldPxToLatLng(dragRef.current.worldX - dx, dragRef.current.worldY - dy, zoom);
    setCenter(next);
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const recenterNashik = () => {
    setCenter(mappable[0]?.approxCoords ?? { lat: 20.005, lng: 73.788 });
    setZoom(13);
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-xs flex flex-col">
      {/* Top Map Toolbar */}
      <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
          <Compass className="w-4 h-4 text-[#059669]" aria-hidden="true" />
          <span>
            Interactive Nashik &amp; Trimbakeshwar Parking Map ({mappable.length}{' '}
            {mappable.length === 1 ? 'location' : 'locations'})
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(17, z + 1))}
            aria-label="Zoom in map"
            className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#059669] inline-flex items-center justify-center"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(10, z - 1))}
            aria-label="Zoom out map"
            className="w-8 h-8 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#059669] inline-flex items-center justify-center"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={recenterNashik}
            aria-label="Reset map center"
            className="h-8 px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:border-[#059669] inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Interactive Tile Canvas */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="region"
        aria-label="Interactive parking locations map"
        className="relative w-full h-[360px] bg-[#E2E8F0] overflow-hidden cursor-grab active:cursor-grabbing select-none"
      >
        {/* OSM Tiles */}
        <div
          className="absolute inset-0 pointer-events-none max-w-full"
          style={{ width: viewportW, height: viewportH }}
        >
          {tiles.map((tile) => (
            <img
              key={tile.key}
              src={tile.url}
              alt=""
              draggable={false}
              className="absolute w-64 h-64 max-w-none opacity-95"
              style={{ left: tile.left, top: tile.top }}
            />
          ))}
        </div>

        {/* Landmark Reference Pins */}
        {KEY_DESTINATIONS.map((dest) => {
          const px = latLngToWorldPx(dest.lat, dest.lng, zoom);
          const left = px.x - topLeftX;
          const top = px.y - topLeftY;
          if (left < -60 || left > viewportW + 60 || top < -40 || top > viewportH + 40) {
            return null;
          }
          return (
            <button
              key={dest.name}
              type="button"
              onClick={() => {
                setCenter({ lat: dest.lat, lng: dest.lng });
                setZoom(14);
              }}
              style={{ left, top }}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0F172A]/85 text-white text-[10px] font-semibold shadow-sm hover:bg-[#EA580C] transition-colors whitespace-nowrap"
              title={`Center map on ${dest.name}`}
            >
              <MapPin className="w-3 h-3 text-[#FB923C]" aria-hidden="true" />
              {dest.name}
            </button>
          );
        })}

        {/* Parking Listing Pins */}
        {mappable.map((space) => {
          if (!space.approxCoords) return null;
          const px = latLngToWorldPx(space.approxCoords.lat, space.approxCoords.lng, zoom);
          const left = px.x - topLeftX;
          const top = px.y - topLeftY;
          if (left < -60 || left > viewportW + 60 || top < -40 || top > viewportH + 40) {
            return null;
          }
          const isSelected = activeListing?.id === space.id;
          const isFull = space.windowAvailable === false;
          return (
            <button
              key={space.id}
              type="button"
              onClick={() => handleSelectPin(space)}
              aria-label={`${space.title}, ${formatINR(space.pricePerHour)} per hour`}
              aria-pressed={isSelected}
              style={{ left, top }}
              className={`absolute -translate-x-1/2 -translate-y-full z-20 px-2.5 py-1 rounded-xl font-mono text-xs font-bold shadow-md border transition-transform whitespace-nowrap ${
                isSelected
                  ? 'bg-[#0F172A] text-white border-white scale-110 z-30'
                  : isFull
                  ? 'bg-[#FEF2F2] text-[#7F1D1D] border-[#DC2626]/40 hover:scale-105'
                  : 'bg-[#059669] text-white border-white hover:bg-[#047857] hover:scale-105'
              }`}
            >
              {formatINR(space.pricePerHour)}/hr
            </button>
          );
        })}

        {/* Attribution + Legend */}
        <div className="absolute bottom-2 left-2 z-20 px-2.5 py-1 rounded-lg bg-white/90 border border-[#E2E8F0] text-[10px] text-[#475569] flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#059669]" /> Parking
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0F172A]" /> Ghat / Zone
          </span>
          <span>© OpenStreetMap</span>
        </div>
      </div>

      {/* Selected Marker Details & Navigation */}
      {activeListing && activeListing.approxCoords && (
        <div className="p-4 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#065F46] text-[11px] font-semibold border border-[#059669]/20">
                <ShieldCheck className="w-3 h-3 text-[#059669]" aria-hidden="true" />
                {activeListing.verificationTier === 'authority_approved'
                  ? 'Authority Approved'
                  : 'Verified Private'}
              </span>
              {activeListing.reviewCount ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F172A]">
                  <Star className="w-3 h-3 text-[#EA580C] fill-[#EA580C]" aria-hidden="true" />
                  {activeListing.averageRating} ({activeListing.reviewCount})
                </span>
              ) : null}
              <span className="font-mono text-xs font-bold text-[#059669]">
                {formatINR(activeListing.pricePerHour)}/hr
              </span>
            </div>

            <h3 className="font-display text-base font-bold text-[#0F172A] truncate">
              {activeListing.title}
            </h3>
            <p className="text-xs text-[#475569]">
              {activeListing.area} · {activeListing.landmarkNote} ·{' '}
              {formatVehicleType(activeListing.vehicleType)} ·{' '}
              {activeListing.remainingCapacity ?? activeListing.capacity} spots
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${activeListing.approxCoords.lat},${activeListing.approxCoords.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:border-[#059669] inline-flex items-center gap-1.5"
            >
              <Navigation className="w-3.5 h-3.5 text-[#EA580C]" aria-hidden="true" />
              Directions
            </a>
            <a
              href={`https://www.openstreetmap.org/?mlat=${activeListing.approxCoords.lat}&mlon=${activeListing.approxCoords.lng}#map=16/${activeListing.approxCoords.lat}/${activeListing.approxCoords.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#0F172A] hover:border-[#059669] inline-flex items-center gap-1"
            >
              OSM
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
            {onViewListing && (
              <button
                type="button"
                onClick={() => onViewListing(activeListing.id)}
                className="min-h-[38px] px-4 rounded-xl bg-[#059669] text-white hover:bg-[#047857] text-xs font-semibold"
              >
                View &amp; Book
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
