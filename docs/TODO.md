# KumbhPark — Implementation TODO

## Foundations & Context
- [x] Inspect PRD, Architecture PDF, and AI Studio frontend
- [x] Create `/docs` persistent AI context system

## Backend Core Infrastructure
- [x] Backend configuration (`env`, `logger`, `constants`)
- [x] Database schema (`schema.mysql.sql`, `schema.sqlite.sql`), adapter (`sqlite` + `mysql`), transaction manager, and seed data
- [x] Centralized error handling (`AppError`, `errorHandler`)
- [x] Request pipeline middlewares (request context, security headers, CORS, rate limiter, session auth, CSRF guard, RBAC, validation)

## Backend Domain Modules
- [x] Identity & Access (`auth`, `users`, password reset, account deletion)
- [x] Areas & Public Search / Discovery (`areas`, `search`, `listings/:id`, availability)
- [x] Owner Listing Management (`create`, `update`, material edit reset, `pause/resume`, `delete`)
- [x] Booking Engine (transactional overlap + capacity lock, idempotency, owner decision, visitor cancel, PII scoping, auto-expiry job)
- [x] Admin Moderation, Audit Log, Abuse Reports, Notifications, Email Queue Adapter, CSV Export

## Verification & Integration
- [x] Unit tests (validation, auth, overlap/capacity)
- [x] Integration tests (authz matrix, full lifecycles, PII isolation)
- [x] Concurrency test (50 parallel booking requests per NFR-05)
- [x] Add Vite `/api` proxy and complete typed `src/services/apiClient.ts`
- [x] Verify live backend server startup, DB connection, auth/RBAC/validation flows, and production build
- [x] Migrate `src/services/kumbhparkStore.tsx` and React pages to live `/api/v1` backend via `kumbhparkApi`
- [x] Add `npm run seed` CLI (`backend/src/db/seedCli.ts`, `backend/package.json`) with `SEED_DEMO_PASSWORD` support
- [!] Production email webhook/SMTP credentials & managed MySQL credentials (awaiting PRD Open Question #6)
