# KumbhPark — Input Validation Rules

All untrusted inputs (body, query, params) are validated server-side (`backend/src/validators/`), returning `422 VALIDATION_ERROR` with field-level details.

- **Auth & Profile:**
  - `name`: required non-empty string, trimmed, 2–120 chars.
  - `email`: required valid email format (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`), trimmed, lowercased, max 255 chars.
  - `phone`: required 10-digit Indian mobile number (`/^\d{10}$/` after stripping spaces/hyphens; 9 and 11 digits rejected per `FR-AUTH-04`).
  - `password`: required string, min 8 chars, max 128 chars.
  - `role` (on register): strictly `'visitor' | 'owner'` (`'admin'` rejected with `403`).
  - `defaultVehicleNumber`: optional string, trimmed uppercase, max 32 chars.
- **Listings:**
  - `title`: required trimmed string, 3–150 chars.
  - `area`: required trimmed string, 2–100 chars.
  - `landmarkNote`: optional trimmed string, max 255 chars (defaults to `<area> locality`).
  - `description`: required trimmed string, 1–1000 chars (`FR-LIST-07`).
  - `vehicleType`: enum `'car' | 'bike' | 'both'`.
  - `pricePerHour`: positive finite integer `> 0` (`FR-LIST-01`).
  - `capacity`: positive integer `>= 1` (`FR-LIST-01`).
  - `approxCoords`: optional `{ lat, lng }` finite numbers within valid latitude/longitude bounds.
  - `photos`: optional array, max 3 items; each `sizeBytes <= 2 * 1024 * 1024`, MIME `image/jpeg` or `image/png` (`FR-LIST-06`).
- **Search Query:**
  - `vehicle`: `'all' | 'car' | 'bike'` (default `'all'`).
  - `maxPrice`: if non-numeric or `<= 0`, ignored with `priceWarning` message (`FR-SRCH-02`).
  - `sort`: `'price' | 'newest'` (default `'price'`).
  - `page`: integer `>= 1`; `limit`: clamped `1..20` (`FR-SRCH-05`).
- **Booking:**
  - `parkingId`: required string.
  - `date`: `YYYY-MM-DD` valid calendar date.
  - `startTime`, `endTime`: `HH:MM` 24-hour format; `startTime` strictly in the future (IST) and `endTime > startTime` (`FR-BOOK-01`).
  - `vehicleNumber`: required non-empty string, trimmed uppercase, 4–32 chars.
  - `idempotencyKey`: required non-empty string, max 128 chars.
- **Moderation & Reports:**
  - `reason` mandatory non-empty string for listing rejection, user/listing suspension/reactivation, admin promotion, booking override, and abuse report submission.
