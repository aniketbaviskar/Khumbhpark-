# KumbhPark — API Contract (`/api/v1`)

All endpoints return JSON (`{ success, message?, code?, data? }`). State-changing routes (`POST`, `PUT`, `PATCH`, `DELETE`) require a valid `kp_csrf` cookie + matching `X-CSRF-Token` header (except `POST /api/v1/payments/webhook`, which verifies `X-Razorpay-Signature` HMAC). Protected routes require a valid signed `HttpOnly` `kp_session` cookie.

## Health & Bootstrap
- `GET /health`, `GET /api/health`, `GET /api/v1/health` — Public. Returns `{ success: true, status: "ok", database: { connected, initialized, client }, data: { status, db, tenantId, timestamp, uptimeSeconds } }` (`503` if DB unavailable).
- `GET /api/v1/auth/csrf` — Public. Issues `kp_csrf` cookie and returns `{ success: true, data: { csrfToken } }`.

## Auth & User Profile
- `POST /api/v1/auth/register` — Public (rate limited). Req: `{ name, email, phone, password, role: "visitor" | "owner" }`. Res `201`. Errors: `403` (admin/invalid role), `409` (`EMAIL_EXISTS`), `422`.
- `POST /api/v1/auth/login` — Public (IP + email lockout after 5 failures). Req: `{ email, password }`. Res `200` with `kp_session`.
- `POST /api/v1/auth/demo-login` — Non-production only (`404` when `NODE_ENV=production`). Req: `{ role: "visitor" | "owner" | "admin" }`.
- `POST /api/v1/auth/logout` — Auth. Clears session cookie and logs audit event.
- `POST /api/v1/auth/logout-all` — Auth. Increments `session_version` to revoke all active sessions and clears cookie.
- `GET /api/v1/auth/me` — Public/Auth. Returns `{ user: UserDTO | null }`.
- `POST /api/v1/auth/password-reset/request` — Public (rate limited). Req: `{ email }`. Res `200`.
- `POST /api/v1/auth/password-reset/confirm` — Public. Req: `{ token, newPassword }`. Res `200`.
- `PATCH /api/v1/users/me` — Auth. Req: `{ name, phone, defaultVehicleNumber?, preferredLanguage? }`. Res `200`.
- `DELETE /api/v1/users/me` — Auth. Anonymizes user when no active future accepted bookings exist (`409` otherwise).

## Discovery, Reviews & Support (Public)
- `GET /api/v1/areas` — Active managed Nashik & Trimbakeshwar areas.
- `GET /api/v1/listings` — Query: `area`, `destination`, `vehicle` (`all|two_wheeler|car|suv|tempo|bus|bike`), `minPrice`, `maxPrice`, `facilities`, `verifiedOnly`, `sort` (`price|price_asc|price_desc|distance|availability|newest`), `date`, `startTime`, `endTime`, `hideUnavailable`, `page`, `limit` (max 20). Res `200`: `{ results, total, page, totalPages, priceWarning }`.
- `GET /api/v1/listings/:id` — Public projection + review stats (`404` if missing, non-approved, paused, or suspended).
- `GET /api/v1/listings/:id/availability` — Query: `date`, `startTime`, `endTime`, `vehicleCategory`. Res `200`: `{ available, remainingCapacity, reason? }`.
- `GET /api/v1/listings/:id/reviews` — Verified reviews + `{ averageRating, reviewCount }`.
- `POST /api/v1/support/messages` — Public/Auth. Req: `{ name, email, topic, message }`. Res `201` with `KP-SUP-...` reference code.

## Owner Listing & Partner Management (`owner` only)
- `GET /api/v1/owner/dashboard` — Owner KPIs, commission/tax/net financials, transactions, and payouts.
- `GET /api/v1/owner/profile` / `PUT /api/v1/owner/profile` — Partner property type & masked payout details (`payoutUpi`, `bankAccountLast4`, `payoutAccountNote`).
- `POST /api/v1/owner/media/photo-signature` — Issues signed Cloudinary upload authorization (`503 MEDIA_STORAGE_UNCONFIGURED` if Cloudinary is not configured).
- `GET /api/v1/owner/listings` / `POST /api/v1/owner/listings` / `PUT /api/v1/owner/listings/:id` — Manage owned listings. Material changes (`pricePerHour`, `area`, `capacity`) on approved listings return status to `pending`.
- `PATCH /api/v1/owner/listings/:id/availability` — Toggle `available`.
- `PATCH /api/v1/owner/listings/:id/schedule` — Update operating hours, weekly days, blocked dates, and capacity (blocked if conflicting accepted bookings exist).
- `DELETE /api/v1/owner/listings/:id` — Soft-remove (`409` if active future accepted bookings exist).
- `GET /api/v1/owner/listings/:id/documents` / `POST /api/v1/owner/listings/:id/documents` — Submit ownership/authority verification documents.

## Bookings & Payments
- `POST /api/v1/bookings/quote` — Public/Auth. Server-side availability + pricing quote (`billableHours`, `commissionInr`, `taxInr`, `totalAmountInr`).
- `POST /api/v1/bookings` — Visitor only. Transactional capacity + duplicate-vehicle check + idempotency key. Res `201` (or `200` on replay).
- `GET /api/v1/bookings/me` — Visitor only. Returns bookings enriched with listing info, `hasReview`, and host contact **only when `status === 'accepted'`**.
- `POST /api/v1/bookings/:id/extend` — Visitor only (unpaid future `pending`/`accepted` bookings only).
- `POST /api/v1/bookings/:id/cancel` — Visitor only. Cancels future `pending`/`accepted` booking and marks paid bookings `refunded`.
- `POST /api/v1/bookings/:id/review` — Visitor only (`accepted`/`completed`, one review per booking).
- `POST /api/v1/payments/orders` — Visitor only. Creates Razorpay order (or sandbox order in non-production).
- `POST /api/v1/payments/verify` — Visitor only. Verifies HMAC signature (Razorpay) or sandbox capture inside a transaction.
- `GET /api/v1/payments/me` — Visitor only. Lists visitor's payment records.
- `POST /api/v1/payments/webhook` — Razorpay webhook verified via `X-Razorpay-Signature` HMAC over raw JSON body.
- `GET /api/v1/owner/bookings` — Owner only.
- `POST /api/v1/owner/bookings/:id/decision` — Owner only (`accepted` | `rejected`).
- `POST /api/v1/owner/bookings/:id/check-in` — Owner only (validates optional `qrToken`).
- `POST /api/v1/owner/bookings/:id/check-out` — Owner only (completes booking and finalizes commission/net owner split).

## Notifications & Reports
- `GET /api/v1/notifications` / `POST /api/v1/notifications/read` — Authenticated.
- `POST /api/v1/reports` — Authenticated (`listing` | `user`).

## Admin Console (`admin` only)
- `GET /api/v1/admin/overview` — Platform counts, GMV, commission, paid count, settled payouts, area counts.
- `GET /api/v1/admin/listings` / `POST /api/v1/admin/listings/:id/moderate` / `POST /api/v1/admin/listings/:id/suspend` / `PATCH /api/v1/admin/listings/:id/capacity`
- `GET /api/v1/admin/documents` / `POST /api/v1/admin/documents/:id/verify`
- `GET /api/v1/admin/users` / `POST /api/v1/admin/users/:id/suspend` / `POST /api/v1/admin/users/:id/promote`
- `GET /api/v1/admin/bookings` / `POST /api/v1/admin/bookings/:id/override`
- `GET /api/v1/admin/reports` / `POST /api/v1/admin/reports/:id/resolve`
- `GET /api/v1/admin/support-messages` / `POST /api/v1/admin/support-messages/:id/resolve`
- `GET /api/v1/admin/settings` / `PUT /api/v1/admin/settings`
- `GET /api/v1/admin/payouts` / `POST /api/v1/admin/payouts`
- `GET /api/v1/admin/audit-logs` / `GET /api/v1/admin/exports/:scope`
