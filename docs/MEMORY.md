# PROJECT MEMORY

## Current State
- **Backend status:** Production-ready modular monolith implemented, live-smoke tested, and verified.
- **Current module:** Complete (all Release 1 P0/P1 backend modules verified).
- **Current implementation phase:** Phase 1 Complete.

## Completed
- Persistent `/docs` context system (15 files including `MEMORY.md`).
- Config (`env.ts`, `logger.ts`, `database.ts`), MongoDB/SQLite/MySQL adapter + schemas + seed (`schema.mysql.sql`, `schema.sqlite.sql`, `seed.ts`, `seedCli.ts` via `npm run seed`, auto-selects `mongodb` when `MONGODB_URI` is set).
- Security & error pipeline (`requestContext`, `securityHeaders`, `rateLimit`, `auth`, `csrf`, `rbac`, `errorHandler`, `validators/schemas.ts`).
- All domain modules: Identity & Access, Search & Areas, Owner Listings, Transactional Bookings (`NFR-05` lock + idempotency + expiry job), Admin Moderation, Append-Only Audit Log, Abuse Reports, Notifications + async Email Queue (console + webhook + retry/DLQ), Privacy-Scoped CSV Export.
- React frontend (`src/services/kumbhparkStore.tsx` + all pages) migrated to live `/api/v1` backend via `src/services/apiClient.ts` + Vite `/api` proxy (`vite.config.ts`).
- Test suite (`14` tests / `6` suites) + live `backend/src/server.ts` HTTP/DB smoke check.

## In Progress
- None.

## Important Decisions
- `DEC-001`: Node.js + Express + TypeScript modular monolith in `backend/src/`.
- `DEC-002`: Dual `sqlite` / `mysql` SQL adapter sharing parameterized SQL repositories.
- `DEC-003`: Signed `HttpOnly; SameSite=Lax` cookie session + `X-CSRF-Token` validation.
- `DEC-004`: Single-tenant R1 (`nashik-kumbh-2027`), ownership-scoped isolation (`owner_id` / `visitor_id`).
- `DEC-005`: Serialized/row-locked transaction for booking overlap & capacity checks.
- `DEC-006`: `POST /api/v1/auth/demo-login` disabled (`404`) in `NODE_ENV=production`.

## Important Constraints
- Free R1 product: no payments, commissions, or billing.
- No exact address or owner phone/email in public projections; host phone visible to visitor only after booking `accepted`; visitor PII visible only to listing owner & admin.
- Never trust client-supplied `userId`, `role`, `tenantId`, or `ownerId`.

## Known Issues
- None. External SMTP/webhook email provider & managed MySQL credentials await PRD Open Question #6.

## Next Actions
- Provision managed MySQL (`DB_CLIENT=mysql`) & email webhook/SMTP env secrets for staging/production deployment.

## Important Files
- `backend/src/app.ts` / `backend/src/server.ts` — Express app wiring, server bootstrap, expiry job.
- `backend/src/config/database.ts` — SQLite/MySQL adapter and transaction manager.
- `backend/src/services/*` & `backend/src/repositories/*` — Domain logic & actor-scoped parameterized SQL.
- `backend/tests/integration/*` — Authz matrix, 50-request concurrency, and workflow tests.
- `src/services/apiClient.ts` — Typed frontend HTTP client covering all `/api/v1` endpoints.
