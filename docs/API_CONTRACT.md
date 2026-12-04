# KumbhPark — API Contract (`/api/v1`)

All endpoints return JSON. Protected/state-changing routes require `kp_session` cookie (where authenticated) and `X-CSRF-Token` header on `POST`/`PUT`/`PATCH`/`DELETE` (except public health/CSRF bootstrap; login/register/reset validate CSRF token obtained from `GET /api/v1/auth/csrf`).

## Health & Bootstrap
- `GET /api/v1/health` — Public. Returns `{ success: true, data: { status: "ok", db: "connected", tenantId: "nashik-kumbh-2027" } }` (`503` if DB unavailable).
- `GET /api/v1/auth/csrf` — Public. Sets/refreshes `kp_csrf` cookie and returns `{ success: true, data: { csrfToken } }`.

## Auth & User Profile
- `POST /api/v1/auth/register` — Public. Req: `{ name, email, phone, password, role: "visitor" | "owner" }`. Res `201`: `{ success: true, message, data: { user } }`. Errors: `403` (admin/invalid role), `409` (duplicate email), `422`.
- `POST /api/v1/auth/login` — Public (rate limited per IP + email). Req: `{ email, password }`. Res `200`: sets `kp_session` cookie, returns `{ success: true, message, data: { user } }`. Errors: `401`, `403` (suspended), `429` (locked 15m).
- `POST /api/v1/auth/demo-login` — Dev/test only (`404` in `NODE_ENV=production`). Req: `{ role: "visitor" | "owner" | "admin" }`.
- `POST /api/v1/auth/logout` — Authenticated. Clears `kp_session` cookie, records audit log. Res `200`.
- `GET /api/v1/auth/me` — Public/Auth. Returns `{ success: true, data: { user: UserDTO | null } }`.
- `POST /api/v1/auth/password-reset/request` — Public. Req: `{ email }`. Res `200` (identical for known/unknown emails).
- `POST /api/v1/auth/password-reset/confirm` — Public. Req: `{ token, newPassword }`. Res `200` (`400`/`422` if expired/used/invalid).
- `PATCH /api/v1/users/me` — Auth (`visitor`/`owner`/`admin`). Req: `{ name, phone, defaultVehicleNumber? }`. Res `200`: `{ user }`.
- `DELETE /api/v1/users/me` — Auth. Anonymizes user if no active future accepted bookings (`409` otherwise). Res `200`.

## Discovery & Search (Public)
- `GET /api/v1/areas` — Public. Returns active managed Nashik areas.
- `GET /api/v1/listings` — Public. Query: `area`, `vehicle` (`all|car|bike`), `maxPrice`, `sort` (`price|newest`), `date`, `startTime`, `endTime`, `hideUnavailable`, `page` (default 1), `limit` (max 20). Res `200`: `{ results, total, page, totalPages, priceWarning }`.
- `GET /api/v1/listings/:id` — Public. Returns `PublicParkingProjection` (`404` if missing, non-approved, paused, or suspended).
- `GET /api/v1/listings/:id/availability` — Public. Query: `date`, `startTime`, `endTime`. Res `200`: `{ available, remainingCapacity, reason? }`.

## Owner Listing Management (`owner` only)
- `GET /api/v1/owner/listings` — Owner. Returns own listings (excluding `removed`).
- `POST /api/v1/owner/listings` — Owner. Req: `{ title, area, landmarkNote?, description, vehicleType, pricePerHour, capacity, approxCoords?, photos?, idempotencyKey? }`. Res `201`.
- `PUT /api/v1/owner/listings/:id` — Owner (must own). Material edit (`pricePerHour`, `area`, `capacity`) on `approved` or edit on `rejected` sets status=`pending`. Res `200`.
- `PATCH /api/v1/owner/listings/:id/availability` — Owner (must own). Toggles `available` flag. Res `200`.
- `DELETE /api/v1/owner/listings/:id` — Owner (must own). Soft-removes unless active future accepted bookings exist (`409`). Res `200`.

## Bookings (Visitor & Owner)
- `POST /api/v1/bookings` — Visitor only (`403` for owner/admin). Req: `{ parkingId, date, startTime, endTime, vehicleNumber, idempotencyKey }`. Res `201` (or `200` on duplicate idempotencyKey). Errors: `403`, `404`, `409` (overlap/capacity), `422`.
- `GET /api/v1/bookings/me` — Visitor only. Returns own bookings enriched with listing info and host phone **only when `status === 'accepted'`**.
- `POST /api/v1/bookings/:id/cancel` — Visitor only (must own). Future `pending`/`accepted` -> `cancelled`. Res `200` (`422` if past, `409` if rejected/expired).
- `GET /api/v1/owner/bookings` — Owner only. Returns bookings for own listings with visitor `name`, `phone`, `vehicleNumber`.
- `POST /api/v1/owner/bookings/:id/decision` — Owner only (must own listing). Req: `{ decision: "accepted" | "rejected", reason? }`. Res `200` (`403` logged if not owner, `409` if non-pending or capacity reached).

## Notifications & Abuse Reports
- `GET /api/v1/notifications` — Auth. Returns actor's notifications.
- `POST /api/v1/notifications/read` — Auth. Marks actor's unread notifications as read.
- `POST /api/v1/reports` — Auth. Req: `{ targetType: "listing" | "user", targetId, reason }`. Merges duplicate open reports from same reporter. Res `201`.

## Admin Moderation (`admin` only)
- `GET /api/v1/admin/overview` — Admin. Returns dashboard counts & area breakdown.
- `GET /api/v1/admin/listings` — Admin. Query: `q`, `status`.
- `POST /api/v1/admin/listings/:id/moderate` — Admin. Req: `{ decision: "approved" | "rejected", reason? }` (`reason` mandatory for `rejected`).
- `POST /api/v1/admin/listings/:id/suspend` — Admin. Req: `{ reason }` (mandatory). Toggles `suspendedByAdmin` and flags active future accepted bookings.
- `GET /api/v1/admin/users` — Admin. Query: `q`, `status` (status or role).
- `POST /api/v1/admin/users/:id/suspend` — Admin. Req: `{ reason }` (mandatory; cannot suspend self).
- `POST /api/v1/admin/users/:id/promote` — Admin. Req: `{ reason }` (mandatory).
- `GET /api/v1/admin/bookings` — Admin. Query: `q`, `status`.
- `POST /api/v1/admin/bookings/:id/override` — Admin. Req: `{ reason }` (mandatory). Cancels booking with audit log.
- `GET /api/v1/admin/reports` — Admin. Lists abuse reports.
- `POST /api/v1/admin/reports/:id/resolve` — Admin. Req: `{ status: "reviewed" | "closed", note? }`.
- `GET /api/v1/admin/audit-logs` — Admin. Read-only append-only audit trail.
- `GET /api/v1/admin/exports/:scope` — Admin (`listings` or `bookings`). Returns privacy-scoped CSV and writes `data.exported` audit entry.
