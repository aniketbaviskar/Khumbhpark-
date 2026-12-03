import { VehicleType } from '../types';

/**
 * Formats an ISO date string or YYYY-MM-DD date string to DD/MM/YYYY (IST) per NFR-18.
 */
export function formatDateIST(dateStr: string): string {
  if (!dateStr) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

/**
 * Formats an ISO timestamp to DD/MM/YYYY HH:mm IST.
 */
export function formatDateTimeIST(isoStr: string): string {
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  const datePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
  const timePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${datePart} ${timePart} IST`;
}

/**
 * Formats 24-hour HH:MM into readable 12-hour IST display (e.g. 07:00 AM).
 */
export function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(':')) return time24;
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatVehicleType(type: VehicleType): string {
  switch (type) {
    case 'both':
      return 'Car & Bike';
    case 'car':
      return 'Car only';
    case 'bike':
      return 'Bike / Scooter';
  }
}

export function computeHoursBetween(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  if (endMins <= startMins) return 0;
  return Number(((endMins - startMins) / 60).toFixed(2));
}

export function toMinutes(time24: string): number {
  const [h, m] = time24.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Public host display name per Privacy/PII rules (e.g. "Sunita Deshmukh" -> "Sunita D.")
 */
export function formatHostPublicName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || 'Local Host';
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/**
 * Validates Indian 10-digit mobile number (FR-AUTH-04: 9 and 11 digits rejected, 10 accepted).
 */
export function isValidIndianPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s-]/g, '');
  return /^\d{10}$/.test(cleaned);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Checks whether a date + startTime is strictly in the future (IST).
 */
export function isFutureSlotIST(dateStr: string, startTime: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(startTime)) {
    return false;
  }
  const slotIso = `${dateStr}T${startTime}:00+05:30`;
  const slotMs = new Date(slotIso).getTime();
  return !Number.isNaN(slotMs) && slotMs > Date.now();
}

export function isFutureBookingDate(dateStr: string, endTime: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(endTime)) {
    return false;
  }
  const endIso = `${dateStr}T${endTime}:00+05:30`;
  const endMs = new Date(endIso).getTime();
  return !Number.isNaN(endMs) && endMs > Date.now();
}
