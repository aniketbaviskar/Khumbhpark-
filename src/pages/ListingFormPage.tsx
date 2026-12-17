import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  ImagePlus,
  ShieldAlert,
  X,
} from 'lucide-react';
import { AppRoute } from '../components/Layout';
import { StatusTag } from '../components/StatusTag';
import { kumbhparkApi, uploadPhotoToCloudinary } from '../services/apiClient';
import { useKumbhPark } from '../services/kumbhparkStore';
import {
  ListingFacilities,
  ParkingDocument,
  ParkingPhoto,
  ParkingSpace,
  VehicleType,
} from '../types';
import { isValidIndianPhone } from '../utils/formatters';

interface ListingFormPageProps {
  editId?: string;
  onNavigate: (route: AppRoute) => void;
}

const STEPS = [
  'Basic info',
  'Location',
  'Parking info',
  'Pricing',
  'Facilities',
  'Documents',
  'Preview & submit',
] as const;

export const ListingFormPage: React.FC<ListingFormPageProps> = ({ editId, onNavigate }) => {
  const { currentUser, loading, areas, listings, createListing, updateListing } = useKumbhPark();
  const existing = editId ? listings.find((s) => s.id === editId) : undefined;
  const syncedEditIdRef = useRef<string | null>(null);

  const [step, setStep] = useState(0);

  // Step 1: Basic Info
  const [title, setTitle] = useState(existing?.title || '');
  const [ownerName, setOwnerName] = useState(existing?.ownerName || currentUser?.name || '');
  const [contactPhone, setContactPhone] = useState(existing?.contactPhone || currentUser?.phone || '');
  const [description, setDescription] = useState(existing?.description || '');

  // Step 2: Location
  const [stateName, setStateName] = useState(existing?.state || 'Maharashtra');
  const [district, setDistrict] = useState(existing?.district || 'Nashik');
  const [city, setCity] = useState(existing?.city || 'Nashik');
  const [area, setArea] = useState(existing?.area || 'Panchavati');
  const [landmarkNote, setLandmarkNote] = useState(existing?.landmarkNote || '');
  const [fullAddress, setFullAddress] = useState(existing?.fullAddress || '');
  const [pinCode, setPinCode] = useState(existing?.pinCode || '422003');
  const [lat, setLat] = useState(existing?.approxCoords ? String(existing.approxCoords.lat) : '');
  const [lng, setLng] = useState(existing?.approxCoords ? String(existing.approxCoords.lng) : '');

  // Step 3: Parking Info
  const [propertyType, setPropertyType] = useState<NonNullable<ParkingSpace['propertyType']>>(
    existing?.propertyType || 'residential'
  );
  const [vehicleType, setVehicleType] = useState<VehicleType>(existing?.vehicleType || 'both');
  const [capacity, setCapacity] = useState(String(existing?.capacity ?? 3));
  const [carCapacity, setCarCapacity] = useState(String(existing?.carCapacity ?? 2));
  const [bikeCapacity, setBikeCapacity] = useState(String(existing?.bikeCapacity ?? 4));
  const [suvCapacity, setSuvCapacity] = useState(String(existing?.suvCapacity ?? 1));
  const [otherCategories, setOtherCategories] = useState(
    (existing?.otherCategories || []).join(', ')
  );

  // Step 4: Pricing
  const [pricePerHour, setPricePerHour] = useState(String(existing?.pricePerHour ?? 40));
  const [minHours, setMinHours] = useState(String(existing?.minHours ?? 1));
  const [maxHours, setMaxHours] = useState(String(existing?.maxHours ?? 24));
  const [carRate, setCarRate] = useState(String(existing?.pricingConfig?.carRate ?? 40));
  const [bikeRate, setBikeRate] = useState(String(existing?.pricingConfig?.bikeRate ?? 20));
  const [suvRate, setSuvRate] = useState(String(existing?.pricingConfig?.suvRate ?? 60));
  const [tempoRate, setTempoRate] = useState(
    existing?.pricingConfig?.tempoRate ? String(existing.pricingConfig.tempoRate) : ''
  );
  const [specialDayLabel, setSpecialDayLabel] = useState(
    existing?.pricingConfig?.specialDayLabel || 'Shahi Snan Peak Day'
  );
  const [specialDayMultiplier, setSpecialDayMultiplier] = useState(
    String(existing?.pricingConfig?.specialDayMultiplier ?? 1.25)
  );

  // Step 5: Facilities
  const [facilities, setFacilities] = useState<ListingFacilities>(
    existing?.facilities || {
      cctv: false,
      securityGuard: false,
      covered: false,
      lighting: true,
      toilet: false,
      drinkingWater: false,
      evCharging: false,
    }
  );

  // Step 6: Documents & Photos
  const [ownershipDocLabel, setOwnershipDocLabel] = useState('Property Tax Receipt / 7-12 Extract');
  const [ownershipDocRef, setOwnershipDocRef] = useState('');
  const [authorityDocLabel, setAuthorityDocLabel] = useState('');
  const [authorityDocRef, setAuthorityDocRef] = useState('');
  const [existingDocs, setExistingDocs] = useState<ParkingDocument[]>([]);
  const [photos, setPhotos] = useState<ParkingPhoto[]>(existing?.photos || []);
  const [photoUploading, setPhotoUploading] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!existing || syncedEditIdRef.current === existing.id) return;
    syncedEditIdRef.current = existing.id;
    setTitle(existing.title || '');
    setOwnerName(existing.ownerName || currentUser?.name || '');
    setContactPhone(existing.contactPhone || currentUser?.phone || '');
    setDescription(existing.description || '');
    setStateName(existing.state || 'Maharashtra');
    setDistrict(existing.district || 'Nashik');
    setCity(existing.city || 'Nashik');
    setArea(existing.area || 'Panchavati');
    setLandmarkNote(existing.landmarkNote || '');
    setFullAddress(existing.fullAddress || '');
    setPinCode(existing.pinCode || '422003');
    setLat(existing.approxCoords ? String(existing.approxCoords.lat) : '');
    setLng(existing.approxCoords ? String(existing.approxCoords.lng) : '');
    setPropertyType(existing.propertyType || 'residential');
    setVehicleType(existing.vehicleType || 'both');
    setCapacity(String(existing.capacity ?? 3));
    setCarCapacity(String(existing.carCapacity ?? 2));
    setBikeCapacity(String(existing.bikeCapacity ?? 4));
    setSuvCapacity(String(existing.suvCapacity ?? 1));
    setOtherCategories((existing.otherCategories || []).join(', '));
    setPricePerHour(String(existing.pricePerHour ?? 40));
    setMinHours(String(existing.minHours ?? 1));
    setMaxHours(String(existing.maxHours ?? 24));
    setCarRate(String(existing.pricingConfig?.carRate ?? 40));
    setBikeRate(String(existing.pricingConfig?.bikeRate ?? 20));
    setSuvRate(String(existing.pricingConfig?.suvRate ?? 60));
    setTempoRate(existing.pricingConfig?.tempoRate ? String(existing.pricingConfig.tempoRate) : '');
    setSpecialDayLabel(existing.pricingConfig?.specialDayLabel || 'Shahi Snan Peak Day');
    setSpecialDayMultiplier(String(existing.pricingConfig?.specialDayMultiplier ?? 1.25));
    setFacilities(
      existing.facilities || {
        cctv: false,
        securityGuard: false,
        covered: false,
        lighting: true,
        toilet: false,
        drinkingWater: false,
        evCharging: false,
      }
    );
    setPhotos(existing.photos || []);
  }, [existing, currentUser?.name, currentUser?.phone]);

  useEffect(() => {
    if (!existing) {
      setExistingDocs([]);
      return;
    }
    let active = true;
    kumbhparkApi.listListingDocuments(existing.id).then((res) => {
      if (active && res.body.success && res.body.data) {
        setExistingDocs(res.body.data.documents);
      }
    });
    return () => {
      active = false;
    };
  }, [existing?.id]);

  if (!currentUser || currentUser.role !== 'owner') {
    return null;
  }

  if (editId && loading && !existing) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 flex flex-col gap-4">
        <div className="h-8 w-56 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] animate-pulse" />
        <div className="h-72 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] animate-pulse" />
      </div>
    );
  }

  if (editId && (!existing || existing.ownerId !== currentUser.id)) {
    return (
      <div className="max-w-lg mx-auto px-4 py-14 text-center flex flex-col items-center gap-3">
        <span className="font-mono text-xs font-semibold text-[#EA580C]">HTTP 403</span>
        <h1 className="font-display text-2xl font-bold text-[#0F172A]">Access restricted</h1>
        <p className="text-sm text-[#475569]">You can only edit listings owned by your account.</p>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'owner' })}
          className="min-h-[44px] px-5 rounded-xl bg-[#059669] text-white text-sm font-semibold"
        >
          Back to Partner Dashboard
        </button>
      </div>
    );
  }

  const willReturnToPending =
    existing?.status === 'approved' &&
    (existing.pricePerHour !== Math.round(Number(pricePerHour)) ||
      existing.area !== area ||
      existing.capacity !== Math.floor(Number(capacity)));

  const readFileHeaderHex = async (file: File): Promise<string> => {
    const buffer = await file.slice(0, 8).arrayBuffer();
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  };

  const isValidImageMagicHex = (mimeType: string, hex: string): boolean => {
    if (mimeType === 'image/jpeg') return hex.startsWith('ffd8ff');
    if (mimeType === 'image/png') return hex.startsWith('89504e470d0a1a0a');
    return false;
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Failed to read image file.'));
      };
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (photos.length + files.length > 3) {
      setError('Maximum 3 photos allowed per listing.');
      return;
    }

    setError(null);
    setPhotoUploading(true);
    let currentCount = photos.length;

    try {
      for (const file of files) {
        if (!['image/jpeg', 'image/png'].includes(file.type)) {
          setError('Only JPEG or PNG photos are accepted.');
          break;
        }
        if (file.size <= 0 || file.size > 2 * 1024 * 1024) {
          setError(`"${file.name}" exceeds the 2 MB file size limit.`);
          break;
        }

        const headerHex = await readFileHeaderHex(file);
        if (!isValidImageMagicHex(file.type, headerHex)) {
          setError(`"${file.name}" does not have a valid JPEG or PNG file signature.`);
          break;
        }

        const authRes = await kumbhparkApi.requestPhotoUploadSignature({
          listingId: existing?.id,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          fileHeaderHex: headerHex,
          existingPhotoCount: currentCount,
        });

        if (authRes.status === 200 && authRes.body.success && authRes.body.data?.configured) {
          const uploaded = await uploadPhotoToCloudinary(file, authRes.body.data);
          setPhotos((prev) => [
            ...prev,
            {
              id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              url: uploaded.secure_url,
              publicId: uploaded.public_id,
              sizeBytes: uploaded.bytes || file.size,
              format: uploaded.format,
              width: uploaded.width,
              height: uploaded.height,
            },
          ]);
          currentCount += 1;
        } else if (
          authRes.status === 503 &&
          authRes.body.code === 'MEDIA_STORAGE_UNCONFIGURED'
        ) {
          // Safe fallback to legacy Base64 only when Cloudinary is not configured on the server
          const dataUrl = await readFileAsDataUrl(file);
          setPhotos((prev) => [
            ...prev,
            {
              id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name,
              dataUrl,
              sizeBytes: file.size,
            },
          ]);
          currentCount += 1;
        } else {
          setError(authRes.body.message || 'Unable to authorize photo upload.');
          break;
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setPhotoUploading(false);
    }
  };

  const validateStep = (targetStep: number): boolean => {
    setError(null);
    if (targetStep === 0) {
      if (!title.trim() || !ownerName.trim() || !description.trim()) {
        setError('Property name, owner name, and description are required.');
        return false;
      }
      if (contactPhone.trim() && !isValidIndianPhone(contactPhone)) {
        setError('Contact number must be a valid 10-digit Indian mobile number.');
        return false;
      }
    } else if (targetStep === 1) {
      if (!area.trim()) {
        setError('Locality / area is required.');
        return false;
      }
      if (lat.trim() && (Number.isNaN(Number(lat)) || Number(lat) < -90 || Number(lat) > 90)) {
        setError('Latitude must be a valid number between -90 and 90.');
        return false;
      }
      if (lng.trim() && (Number.isNaN(Number(lng)) || Number(lng) < -180 || Number(lng) > 180)) {
        setError('Longitude must be a valid number between -180 and 180.');
        return false;
      }
    } else if (targetStep === 2) {
      if (!Number.isFinite(Number(capacity)) || Number(capacity) < 1) {
        setError('Total parking capacity must be at least 1.');
        return false;
      }
    } else if (targetStep === 3) {
      if (!Number.isFinite(Number(pricePerHour)) || Number(pricePerHour) <= 0) {
        setError('Hourly rate must be greater than ₹0.');
        return false;
      }
      const minH = Number(minHours) || 1;
      const maxH = Number(maxHours) || 24;
      if (minH < 1 || maxH < minH) {
        setError('Maximum booking hours must be greater than or equal to minimum hours.');
        return false;
      }
    }
    return true;
  };

  const validateCurrentStep = (): boolean => validateStep(step);

  const handleSubmit = async (saveAsDraft: boolean) => {
    if (submitting) return;
    for (let s = 0; s <= 3; s++) {
      if (!validateStep(s)) {
        setStep(s);
        return;
      }
    }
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
      landmarkNote: landmarkNote.trim() || `${area} locality`,
      description,
      vehicleType,
      pricePerHour: Number(pricePerHour),
      capacity: Number(capacity),
      approxCoords,
      photos,
      ownerName,
      contactPhone,
      state: stateName,
      district,
      city,
      fullAddress,
      pinCode,
      propertyType,
      carCapacity: Number(carCapacity) || 0,
      bikeCapacity: Number(bikeCapacity) || 0,
      suvCapacity: Number(suvCapacity) || 0,
      otherCategories: otherCategories
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      minHours: Number(minHours) || 1,
      maxHours: Number(maxHours) || 24,
      pricingConfig: {
        carRate: Number(carRate) || Number(pricePerHour),
        bikeRate: Number(bikeRate) || Math.round(Number(pricePerHour) / 2),
        suvRate: Number(suvRate) || Math.round(Number(pricePerHour) * 1.4),
        tempoRate: tempoRate.trim() && Number(tempoRate) > 0 ? Number(tempoRate) : undefined,
        specialDayLabel: specialDayLabel.trim() || undefined,
        specialDayMultiplier: Number(specialDayMultiplier) || 1,
      },
      facilities,
      saveAsDraft,
    };

    const res = existing ? await updateListing(existing.id, payload) : await createListing(payload);
    if (res.ok && res.data) {
      if (ownershipDocRef.trim()) {
        const docRes = await kumbhparkApi.submitListingDocument(res.data.id, {
          docType: 'ownership',
          docLabel: ownershipDocLabel.trim() || 'Ownership Proof',
          fileRef: ownershipDocRef.trim(),
        });
        if (!docRes.body.success) {
          setError(docRes.body.message || 'Listing saved, but ownership document failed to attach.');
          setSubmitting(false);
          return;
        }
      }
      if (authorityDocRef.trim() && authorityDocLabel.trim()) {
        const authDocRes = await kumbhparkApi.submitListingDocument(res.data.id, {
          docType: 'authority_approval',
          docLabel: authorityDocLabel.trim(),
          fileRef: authorityDocRef.trim(),
        });
        if (!authDocRes.body.success) {
          setError(authDocRes.body.message || 'Listing saved, but authority document failed to attach.');
          setSubmitting(false);
          return;
        }
      }
      onNavigate({ name: 'owner' });
    } else {
      setError(res.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'owner' })}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#059669] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Partner Dashboard
        </button>
        <span className="text-xs font-mono font-semibold text-[#475569]">
          Step {step + 1} of {STEPS.length}
        </span>
      </div>

      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
          {existing ? `Edit ${existing.title}` : 'Register a Parking Space'}
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Every property enters moderator verification before appearing in public search. Owners cannot self-approve listings.
        </p>
      </div>

      {/* Step Indicator */}
      <nav aria-label="Registration steps" className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              setError(null);
              setStep(idx);
            }}
            className={`px-2.5 py-2 rounded-xl text-xs font-semibold border text-left transition-colors ${
              step === idx
                ? 'bg-[#059669] text-white border-[#059669]'
                : idx < step
                ? 'bg-[#ECFDF5] text-[#065F46] border-[#059669]/25'
                : 'bg-white text-[#475569] border-[#E2E8F0]'
            }`}
          >
            <span className="block font-mono text-[10px] opacity-80">0{idx + 1}</span>
            <span className="truncate block">{label}</span>
          </button>
        ))}
      </nav>

      {willReturnToPending && (
        <div
          role="alert"
          className="rounded-xl bg-[#FFF7ED] text-[#9A3412] border border-[#EA580C]/25 p-4 text-xs font-medium flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Changing hourly price, locality, or capacity on an approved listing automatically returns it to Pending Verification.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FEF2F2] text-[#7F1D1D] border border-[#DC2626]/25 p-4 text-xs font-medium flex items-start gap-2.5"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-6 sm:p-8 flex flex-col gap-5">
        {step === 0 && (
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">1. Basic Information</h2>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Property name *</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Panchavati Courtyard Parking"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A]"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Owner name *</span>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A]"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Contact number *</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="9823012345"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono text-[#0F172A]"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Property description *</span>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe gate width, paved/unpaved surface, shade, and walking access to nearby ghats or shuttle stops."
                className="w-full px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm text-[#0F172A]"
              />
            </label>
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">2. Location Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">State</span>
                <input
                  type="text"
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">District</span>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">City</span>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Locality / Area *</span>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                >
                  {areas.map((a) => (
                    <option key={a.id} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">PIN code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  placeholder="422003"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">Landmark note (public)</span>
              <input
                type="text"
                value={landmarkNote}
                onChange={(e) => setLandmarkNote(e.target.value)}
                placeholder="e.g. 500m from Kalaram Mandir East Gate"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">
                Complete street address (private — shared only after booking acceptance)
              </span>
              <textarea
                rows={2}
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
                placeholder="Plot / House No, Street, Lane..."
                className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Latitude</span>
                <input
                  type="text"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  placeholder="20.0059"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Longitude</span>
                <input
                  type="text"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  placeholder="73.7950"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">3. Parking Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Property type</span>
                <select
                  value={propertyType}
                  onChange={(e) =>
                    setPropertyType(e.target.value as NonNullable<ParkingSpace['propertyType']>)
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                >
                  <option value="residential">Residential Driveway / Courtyard</option>
                  <option value="commercial">Commercial Compound</option>
                  <option value="society">Housing Society</option>
                  <option value="open_plot">Open Plot / Ground</option>
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Primary vehicle support</span>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                >
                  <option value="both">Cars &amp; Two-wheelers</option>
                  <option value="car">Cars Only</option>
                  <option value="bike">Two-wheelers Only</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Total capacity *</span>
                <input
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Car slots</span>
                <input
                  type="number"
                  min={0}
                  value={carCapacity}
                  onChange={(e) => setCarCapacity(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">2-Wheeler slots</span>
                <input
                  type="number"
                  min={0}
                  value={bikeCapacity}
                  onChange={(e) => setBikeCapacity(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">SUV slots</span>
                <input
                  type="number"
                  min={0}
                  value={suvCapacity}
                  onChange={(e) => setSuvCapacity(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[#0F172A]">
                Other permitted categories (comma-separated, e.g. Tempo, Mini-bus)
              </span>
              <input
                type="text"
                value={otherCategories}
                onChange={(e) => setOtherCategories(e.target.value)}
                placeholder="Tempo Traveller"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
              />
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">4. Pricing &amp; Duration</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Base hourly rate (₹) *</span>
                <input
                  type="number"
                  min={1}
                  value={pricePerHour}
                  onChange={(e) => setPricePerHour(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Min booking hours</span>
                <input
                  type="number"
                  min={1}
                  value={minHours}
                  onChange={(e) => setMinHours(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Max booking hours</span>
                <input
                  type="number"
                  min={1}
                  value={maxHours}
                  onChange={(e) => setMaxHours(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Car ₹/hr</span>
                <input
                  type="number"
                  min={1}
                  value={carRate}
                  onChange={(e) => setCarRate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">2-Wheeler ₹/hr</span>
                <input
                  type="number"
                  min={1}
                  value={bikeRate}
                  onChange={(e) => setBikeRate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">SUV ₹/hr</span>
                <input
                  type="number"
                  min={1}
                  value={suvRate}
                  onChange={(e) => setSuvRate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Tempo / Bus ₹/hr</span>
                <input
                  type="number"
                  min={1}
                  value={tempoRate}
                  onChange={(e) => setTempoRate(e.target.value)}
                  placeholder="Optional"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E2E8F0]">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Special-day pricing label</span>
                <input
                  type="text"
                  value={specialDayLabel}
                  onChange={(e) => setSpecialDayLabel(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#0F172A]">Special-day multiplier</span>
                <input
                  type="number"
                  step="0.05"
                  min={1}
                  max={3}
                  value={specialDayMultiplier}
                  onChange={(e) => setSpecialDayMultiplier(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-mono"
                />
              </label>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">5. Available Facilities</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  ['cctv', 'CCTV surveillance'],
                  ['securityGuard', 'Security guard / attendant'],
                  ['covered', 'Covered / shaded parking'],
                  ['lighting', 'Night lighting'],
                  ['toilet', 'Toilet access'],
                  ['drinkingWater', 'Drinking water'],
                  ['evCharging', 'EV charging point'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-3 p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer hover:border-[#059669]"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(facilities[key])}
                    onChange={(e) =>
                      setFacilities((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="rounded border-[#CBD5E1] text-[#059669] focus:ring-[#059669]"
                  />
                  <span className="text-sm font-medium text-[#0F172A]">{label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="flex flex-col gap-5">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              6. Verification Documents &amp; Photos
            </h2>

            {existingDocs.length > 0 && (
              <div className="rounded-xl bg-white border border-[#E2E8F0] p-4 flex flex-col gap-2">
                <span className="text-xs font-semibold text-[#0F172A]">
                  Submitted Verification Documents ({existingDocs.length})
                </span>
                <div className="flex flex-col gap-2">
                  {existingDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 text-xs bg-[#F8FAFC] rounded-lg px-3 py-2 border border-[#E2E8F0]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0F172A] truncate">{doc.docLabel}</p>
                        <p className="font-mono text-[11px] text-[#64748B] truncate">
                          {doc.docType} · {doc.fileRef}
                        </p>
                      </div>
                      <StatusTag
                        status={
                          doc.verificationStatus === 'verified' ? 'approved' : doc.verificationStatus
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex flex-col gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <FileText className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                Ownership / Authorization Proof
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={ownershipDocLabel}
                  onChange={(e) => setOwnershipDocLabel(e.target.value)}
                  placeholder="Document title (e.g. 7/12 Extract)"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#CBD5E1] text-xs"
                />
                <input
                  type="text"
                  value={ownershipDocRef}
                  onChange={(e) => setOwnershipDocRef(e.target.value)}
                  placeholder="Document reference / file ID"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#CBD5E1] text-xs font-mono"
                />
              </div>

              <span className="text-xs font-semibold text-[#0F172A] pt-2">
                Authority / Municipal Approval (optional — required only for Authority-Approved badge)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={authorityDocLabel}
                  onChange={(e) => setAuthorityDocLabel(e.target.value)}
                  placeholder="Permit title (if applicable)"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#CBD5E1] text-xs"
                />
                <input
                  type="text"
                  value={authorityDocRef}
                  onChange={(e) => setAuthorityDocRef(e.target.value)}
                  placeholder="Permit reference number"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#CBD5E1] text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-[#0F172A]">
                Property photographs (up to 3 JPEG/PNG, max 2 MB each)
              </span>
              <label className="flex items-center justify-center gap-2 min-h-[56px] px-4 rounded-xl border border-dashed border-[#059669] bg-[#ECFDF5]/40 text-xs font-semibold text-[#065F46] cursor-pointer hover:bg-[#ECFDF5]">
                <ImagePlus className="w-4 h-4" aria-hidden="true" />
                <span>
                  {photoUploading
                    ? 'Uploading photo securely...'
                    : `Select JPEG or PNG photos (${photos.length}/3 uploaded)`}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  multiple
                  disabled={photoUploading}
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>

              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-3 mt-1">
                  {photos.map((p) => (
                    <div key={p.id} className="relative rounded-xl overflow-hidden border border-[#E2E8F0]">
                      <img
                        src={p.url || p.dataUrl}
                        alt={p.name}
                        className="w-full h-24 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((item) => item.id !== p.id))}
                        aria-label={`Remove ${p.name}`}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#0F172A]/80 text-white inline-flex items-center justify-center"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="flex flex-col gap-4">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">7. Preview &amp; Submit</h2>
            <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-xs text-[#64748B]">Property</span>
                <p className="font-semibold text-[#0F172A]">{title || '—'}</p>
              </div>
              <div>
                <span className="text-xs text-[#64748B]">Location</span>
                <p className="font-semibold text-[#0F172A]">
                  {area}, {city} ({pinCode})
                </p>
              </div>
              <div>
                <span className="text-xs text-[#64748B]">Capacity &amp; Type</span>
                <p className="font-semibold text-[#0F172A]">
                  {capacity} slots · {propertyType}
                </p>
              </div>
              <div>
                <span className="text-xs text-[#64748B]">Base Hourly Rate</span>
                <p className="font-mono font-bold text-[#059669]">₹{pricePerHour}/hr</p>
              </div>
            </div>
            <div className="rounded-xl bg-[#ECFDF5] border border-[#059669]/20 p-4 text-xs text-[#065F46] flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Submitting sends this property to KumbhPark moderators for verification. Private verification is clearly distinguished from authority-approved parking.
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#0F172A] disabled:opacity-40"
          >
            Previous
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  if (validateCurrentStep()) setStep((s) => Math.min(STEPS.length - 1, s + 1));
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#059669] text-white hover:bg-[#047857] text-sm font-semibold inline-flex items-center gap-1.5"
              >
                Next step
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(true)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#0F172A] hover:border-[#059669]"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(false)}
                  className="min-h-[44px] px-6 rounded-xl bg-[#059669] text-white hover:bg-[#047857] text-sm font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Submit for Verification'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
