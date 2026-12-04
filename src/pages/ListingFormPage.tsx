import React, { useState } from 'react';
import { AlertTriangle, ArrowLeft, ImagePlus, ShieldAlert, X } from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { useKumbhPark } from '../services/kumbhparkStore';
import { ParkingPhoto, VehicleType } from '../types';

interface ListingFormPageProps {
  editId?: string;
  onNavigate: (route: AppRoute) => void;
}

export const ListingFormPage: React.FC<ListingFormPageProps> = ({
  editId,
  onNavigate,
}) => {
  const { currentUser, areas, listings, createListing, updateListing } = useKumbhPark();

  const existing = editId ? listings.find((s) => s.id === editId) : undefined;

  const [title, setTitle] = useState(existing?.title || '');
  const [area, setArea] = useState(existing?.area || 'Panchavati');
  const [landmarkNote, setLandmarkNote] = useState(existing?.landmarkNote || '');
  const [vehicleType, setVehicleType] = useState<VehicleType>(existing?.vehicleType || 'both');
  const [pricePerHour, setPricePerHour] = useState(String(existing?.pricePerHour ?? 40));
  const [capacity, setCapacity] = useState(String(existing?.capacity ?? 3));
  const [description, setDescription] = useState(existing?.description || '');
  const [lat, setLat] = useState(existing?.approxCoords ? String(existing.approxCoords.lat) : '');
  const [lng, setLng] = useState(existing?.approxCoords ? String(existing.approxCoords.lng) : '');
  const [photos, setPhotos] = useState<ParkingPhoto[]>(existing?.photos || []);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!currentUser || currentUser.role !== 'owner') {
    return null;
  }

  // Ownership check on edit
  if (editId && (!existing || existing.ownerId !== currentUser.id)) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center flex flex-col items-center gap-3">
        <span className="font-mono text-xs font-semibold text-[#943400]">HTTP 403</span>
        <h1 className="font-display text-2xl font-bold text-[#1B1C1A]">Access restricted</h1>
        <p className="text-sm text-[#57423A]">You can only edit listings owned by your account.</p>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'owner' })}
          className="min-h-[44px] px-5 rounded-lg bg-[#943400] text-[#FFFFFF] text-sm font-semibold"
        >
          Back to Owner Portal
        </button>
      </div>
    );
  }

  const willReturnToPending =
    existing?.status === 'approved' &&
    (existing.pricePerHour !== Math.round(Number(pricePerHour)) ||
      existing.area !== area ||
      existing.capacity !== Math.floor(Number(capacity)));

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    if (photos.length + files.length > 3) {
      setError('Maximum 3 photos allowed per listing (FR-LIST-06).');
      return;
    }

    files.forEach((file) => {
      if (!['image/jpeg', 'image/png'].includes(file.type)) {
        setError('Only JPEG or PNG photos are accepted.');
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        setError(`"${file.name}" exceeds the 2 MB file size limit.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => [
            ...prev,
            {
              id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              dataUrl: reader.result as string,
              sizeBytes: file.size,
            },
          ]);
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    const parsedLat = lat.trim() ? Number(lat.trim()) : undefined;
    const parsedLng = lng.trim() ? Number(lng.trim()) : undefined;
    const approxCoords =
      parsedLat !== undefined &&
      parsedLng !== undefined &&
      !Number.isNaN(parsedLat) &&
      !Number.isNaN(parsedLng)
        ? { lat: parsedLat, lng: parsedLng }
        : undefined;

    const payload = {
      title,
      area,
      landmarkNote,
      description,
      vehicleType,
      pricePerHour: Number(pricePerHour),
      capacity: Number(capacity),
      approxCoords,
      photos,
    };

    const res = existing ? await updateListing(existing.id, payload) : await createListing(payload);
    if (res.ok) {
      onNavigate({ name: 'owner' });
    } else {
      setError(res.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
      <div>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'owner' })}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#943400] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Owner Portal
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7">
          <h1 className="font-display text-3xl font-bold text-[#1B1C1A] mb-5">
            {existing ? 'Edit parking space' : 'Submit a parking space'}
          </h1>

          <form
            onSubmit={handleSubmit}
            className="bg-[#FFFFFF] rounded-xl border border-[#DEC0B6] p-6 flex flex-col gap-4"
          >
            {error && (
              <div
                role="alert"
                className="rounded-lg bg-[#FFDAD6] text-[#410002] p-3 text-xs font-medium"
              >
                {error}
              </div>
            )}

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">Listing title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Panchavati Courtyard"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#DEC0B6] text-sm"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#1B1C1A]">Nashik area / locality</span>
                <select
                  required
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#DEC0B6] text-sm"
                >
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
                <span className="text-xs font-semibold text-[#1B1C1A]">Accepted vehicle types</span>
                <select
                  required
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#DEC0B6] text-sm"
                >
                  <option value="both">Both (Car &amp; Bike)</option>
                  <option value="car">Car only</option>
                  <option value="bike">Bike / Scooter only</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#1B1C1A]">
                Approximate distance or landmark
              </span>
              <input
                type="text"
                value={landmarkNote}
                onChange={(e) => setLandmarkNote(e.target.value)}
                placeholder="e.g. 600m walk to Ramkund Ghat"
                className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#DEC0B6] text-sm"
              />
            </label>

            <div className="grid grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#1B1C1A]">Price per hour (₹)</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={pricePerHour}
                  onChange={(e) => setPricePerHour(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#DEC0B6] text-sm font-mono tabular-nums"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#1B1C1A]">Vehicle capacity</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-[#DEC0B6] text-sm font-mono tabular-nums"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1B1C1A]">Public description</span>
                <span className="text-xs font-mono text-[#57423A] tabular-nums">
                  {description.length} / 1000
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={1000}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe shade, surface type, and gate clearance without revealing your exact house number..."
                className="w-full px-3 py-2 rounded-lg border border-[#DEC0B6] text-sm"
              />
            </label>

            {/* Optional Approximate Coordinates (FR-SRCH-08) */}
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-[#EAE8E5]">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#57423A]">
                  Approx. Latitude (optional)
                </span>
                <input
                  type="text"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  placeholder="20.0085"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DEC0B6] text-xs font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#57423A]">
                  Approx. Longitude (optional)
                </span>
                <input
                  type="text"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  placeholder="73.7918"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#DEC0B6] text-xs font-mono"
                />
              </label>
            </div>

            {/* Optional Photos (FR-LIST-06: JPEG/PNG <= 2 MB, max 3) */}
            <div className="flex flex-col gap-2 pt-2 border-t border-[#EAE8E5]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1B1C1A]">
                  Photos (optional · JPEG/PNG up to 2 MB, max 3)
                </span>
                <span className="text-xs text-[#57423A] tabular-nums">{photos.length}/3</span>
              </div>
              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((p) => (
                    <div key={p.id} className="relative">
                      <img
                        src={p.dataUrl}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-20 object-cover rounded-lg border border-[#DEC0B6]"
                      />
                      <button
                        type="button"
                        aria-label={`Remove ${p.name}`}
                        onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#1B1C1A]/80 text-[#FFFFFF] inline-flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {photos.length < 3 && (
                <label className="inline-flex items-center gap-2 self-start min-h-[38px] px-3.5 rounded-lg border border-[#DEC0B6] bg-[#F5F3F0] hover:bg-[#EAE8E5] text-xs font-semibold text-[#1B1C1A] cursor-pointer">
                  <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  <span>Upload photo</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    multiple
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {willReturnToPending && (
              <div
                role="alert"
                className="rounded-lg bg-[#FFE8CC] text-[#5C3000] p-3 text-xs font-medium flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Editing price, area, or capacity on an approved listing will return it to <strong>Pending Review</strong> and remove it from public search until re-approved.
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-lg bg-[#943400] text-[#FFFFFF] hover:bg-[#B44B1A] disabled:opacity-50 text-sm font-semibold mt-2"
            >
              {submitting
                ? 'Saving...'
                : existing
                ? 'Save listing changes'
                : 'Submit for approval'}
            </button>
          </form>
        </div>

        <aside className="lg:col-span-5 flex flex-col gap-4 lg:pt-12">
          <div
            role="note"
            className="bg-[#FFE8CC] text-[#5C3000] rounded-xl p-5 flex items-start gap-3"
          >
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <span className="font-display text-base font-semibold">Protect your privacy</span>
              <p className="text-xs leading-relaxed">
                Never publish your exact house number, gate PIN, or private access instructions in the public description. Share those directly only after accepting a visitor’s request.
              </p>
            </div>
          </div>

          <div className="bg-[#F5F3F0] rounded-xl border border-[#DEC0B6] p-5 flex flex-col gap-1.5">
            <span className="font-display text-base font-semibold text-[#1B1C1A]">
              Moderation policy
            </span>
            <p className="text-xs text-[#57423A] leading-relaxed">
              New listings and material edits (price, area, capacity) are reviewed by an admin before going live in public search.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
