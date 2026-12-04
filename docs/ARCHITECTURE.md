# KumbhPark — Architecture

Derived from `public/assets/aistudio/KumbhPark_Architecture_969e0266.pdf` (Pages 1–6).

## Architectural Style
- **Modular Monolith** (one deployable Node.js/Express backend with strict module boundaries; modules interact only through service interfaces, never reading another module's repository/tables directly).
- **Single-Tenant Release 1, Tenant-Ready Schema:** Release 1 serves `nashik-kumbh-2027` (`tenant_id` constant resolved in Request Context) and isolates data by **ownership** (`owner_id` / `visitor_id`).

## High-Level Data Flow
```text
Client (React Web App / Mobile Browser)
   ↓ HTTPS (Edge/WAF/LB in prod)
Express App (backend/src/app.ts)
   ↓ Request Pipeline (order enforced):
     1. Request Context (requestId, tenantId)
     2. Security Headers & CORS
     3. Rate Limiter (login/register/search)
     4. Session Authentication (signed HttpOnly cookie + idle timeout)
     5. CSRF Validation (state-changing routes)
     6. RBAC Route Guard (guest / visitor / owner / admin)
     7. Ownership Policy (actor owns listing/booking)
     8. Input Validation
   ↓
Controller (HTTP mapping, status codes)
   ↓
Service (Business logic, rules, transactions, audit orchestration)
   ↓
Repository (Parameterized SQL only, actor-scoped predicates)
   ↓
Database (MySQL in prod / SQLite for zero-setup dev & test)
```

## Domain Modules (`backend/src/`)
1. **Identity & Access** (`authService`, `userService`) — registration, login, logout, idle timeout, rate limit, password reset, profile, deletion.
2. **Listing Management** (`listingService`) — owner CRUD, material-edit re-moderation, pause/resume, delete guard.
3. **Search & Discovery** (`searchService`, `areaService`) — public projection, filters, sorting, pagination, slot window availability.
4. **Booking** (`bookingService`) — transactional overlap + capacity lock, idempotency, accept/reject/cancel, auto-expiry.
5. **Moderation & Admin** (`adminService`) — counts, approve/reject with reason, suspend/reactivate, booking override, admin promotion, CSV export logging.
6. **Audit** (`auditService`) — append-only audit rows committed in the same transaction as mutations.
7. **Notifications** (`notificationService` + async email queue/job) — in-app notifications (P0 truth) + non-blocking email queue with retry/DLQ semantics (P1).
8. **Reporting & Support** (`reportService`) — abuse report submission with duplicate merging, admin triage/resolution, area/booking reports.

## Key Business Flows
- **Booking Request (F4):** `Visitor -> POST /api/v1/bookings -> Auth/RBAC (visitor) -> Validation -> Begin Txn -> Lock Listing -> Check Overlap & Capacity -> Insert Booking (pending) + Audit + In-app Notification -> Commit -> Async Email Enqueue -> 201`.
- **Owner Decision (F5):** `Owner -> POST /api/v1/owner/bookings/:id/decision -> Auth/RBAC/Ownership -> Begin Txn -> Verify Pending -> Recheck Accepted Capacity -> Update Booking + Audit + Notification -> Commit -> Async Email Enqueue -> 200`.
- **Public Search (F3):** `Guest/User -> GET /api/v1/listings -> Validate filters -> Query approved & available & not suspended & active owner -> Return PublicParkingProjection (no PII/exact address)`.
