export function toMinutes(time24: string): number {
  if (!/^\d{2}:\d{2}$/.test(time24)) return Number.NaN;
  const [h, m] = time24.split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return Number.NaN;
  return h * 60 + m;
}

export function computeHoursBetween(startTime: string, endTime: string): number {
  const startMins = toMinutes(startTime);
  const endMins = toMinutes(endTime);
  if (Number.isNaN(startMins) || Number.isNaN(endMins) || endMins <= startMins) return 0;
  return Number(((endMins - startMins) / 60).toFixed(2));
}

export function intervalsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  const s1 = toMinutes(aStart);
  const e1 = toMinutes(aEnd);
  const s2 = toMinutes(bStart);
  const e2 = toMinutes(bEnd);
  if ([s1, e1, s2, e2].some((n) => Number.isNaN(n))) return false;
  return s1 < e2 && e1 > s2;
}

export function getTodayIST(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function isValidDateYMD(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isFutureSlotIST(dateStr: string, startTime: string): boolean {
  if (!isValidDateYMD(dateStr) || Number.isNaN(toMinutes(startTime))) {
    return false;
  }
  const slotMs = new Date(`${dateStr}T${startTime}:00+05:30`).getTime();
  return !Number.isNaN(slotMs) && slotMs > Date.now();
}

export function isFutureBookingEndIST(dateStr: string, endTime: string): boolean {
  if (!isValidDateYMD(dateStr) || Number.isNaN(toMinutes(endTime))) {
    return false;
  }
  const endMs = new Date(`${dateStr}T${endTime}:00+05:30`).getTime();
  return !Number.isNaN(endMs) && endMs > Date.now();
}

export function formatHostPublicName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || 'Local Host';
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
