# KumbhPark — Architecture Decision Log

## DEC-001
- **Decision:** Implement the backend in Node.js + Express + TypeScript inside `backend/src/` rather than Python + Flask.
- **Why:** The repository `package.json` already provides `express`, `@types/express`, `dotenv`, `tsx`, and `typescript`, and the project's backend specification expects a Node.js `backend/` layout. Meanwhile, Flask was the legacy prototype baseline referenced in the PRD.
- **Alternatives considered:** Python + Flask (would introduce a second runtime and duplicate tooling alongside the existing Node/Express workspace).
- **Impact:** Preserves 100% of the Modular Monolith architecture, L1–L5 isolation, request pipeline, and transactional guarantees from the Architecture PDF while running seamlessly with the existing Vite + React + Express stack.
- **Date:** 2026-12-04

## DEC-002
- **Decision:** Support a dual SQL database adapter (`DB_CLIENT=mysql` via `mysql2` for production MySQL, and `DB_CLIENT=sqlite` via Node 24's built-in `node:sqlite` for zero-setup local development and automated tests), sharing parameterized SQL repositories and an explicit transaction manager.
- **Why:** PRD and Architecture PDF specify MySQL for production, while local development and CI test execution require zero external database daemon dependencies so tests run deterministically out of the box.
- **Alternatives considered:** MySQL-only (blocks local run/tests without a running MySQL service); in-memory store (does not test SQL persistence, constraints, or transaction locking).
- **Impact:** Production schema is maintained in `backend/src/db/schema.mysql.sql`; local dev and integration/concurrency tests execute against real SQL transactions (`BEGIN IMMEDIATE` in SQLite; `START TRANSACTION` + `SELECT ... FOR UPDATE` in MySQL).
- **Date:** 2026-12-04

## DEC-003
- **Decision:** Use signed `HttpOnly; SameSite=Lax` session cookies (`kp_session`) with HMAC-SHA256 verification and embedded `lastActivityAt` for 30-minute idle timeout, rather than stateless long-lived localStorage JWTs.
- **Why:** Matches Architecture PDF (L1 Session auth: signed Secure/HttpOnly/SameSite cookie, idle timeout) and PRD (`FR-AUTH-05`, `FR-AUTH-06`, `NFR-08`). Also enforces `X-CSRF-Token` validation (`NFR-09`) on state-changing requests.
- **Alternatives considered:** Bearer JWT in `localStorage` (vulnerable to XSS token theft and harder to enforce CSRF + idle session semantics cleanly).
- **Impact:** Browser clients automatically send the cookie with `credentials: 'include'`, and state-changing calls include `X-CSRF-Token`.
- **Date:** 2026-12-04

## DEC-004
- **Decision:** Keep single-tenant R1 (`tenant_id = 'nashik-kumbh-2027'`) injected at Request Context (Step 2 of pipeline) and isolate all private resources by actor ownership (`owner_id` / `visitor_id`) in repositories.
- **Why:** Directly mandated by Architecture PDF Page 1 & Page 4 (Tenancy Note & Multi-Tenancy Model Decision).
- **Alternatives considered:** Multi-schema or DB-per-tenant (explicitly rejected in Architecture PDF for R1).
- **Impact:** Every query filters by `tenant_id`, and every private repository method accepts `actor` and enforces ownership predicates.
- **Date:** 2026-12-04

## DEC-005
- **Decision:** Enforce booking overlap & capacity checks inside a single serialized/row-locked database transaction (`FR-BOOK-02`, `FR-BOOK-03`, `NFR-05`), plus `idempotencyKey` deduplication.
- **Why:** Prevents race conditions when 50+ concurrent booking requests target the same slot or when an owner accepts overlapping pending requests.
- **Alternatives considered:** Application-level check before insert (vulnerable to TOCTOU double-booking race conditions).
- **Impact:** Concurrent requests for the final remaining capacity slot serialize cleanly; only capacity `N` succeed and `N+1` receives `409 Conflict`.
- **Date:** 2026-12-04

## DEC-006
- **Decision:** Keep non-production demo quick-login endpoint (`POST /api/v1/auth/demo-login`) disabled when `NODE_ENV=production`.
- **Why:** The existing AI Studio frontend includes demo role-switch buttons in `AuthPage.tsx` for evaluators. Blocking this in production satisfies `FR-AUTH-03`/`FR-AUTH-09` while keeping dev/demo UX intact.
- **Alternatives considered:** Removing demo login entirely or leaving it enabled in production (unacceptable security risk).
- **Impact:** Evaluators can test roles locally; production requires real email + password credentials.
- **Date:** 2026-12-04

## DEC-007
- **Decision:** Add native MongoDB driver (`mongodb`) adapter (`DB_CLIENT=mongodb` / auto-selected when `MONGODB_URI` is set) alongside the SQLite/MySQL SQL adapter, and wire `src/services/kumbhparkStore.tsx` directly to `/api/v1` via `src/services/apiClient.ts`.
- **Why:** User explicitly requested connecting both frontend and backend to MongoDB (`MONGODB_URI`) while preserving zero-setup offline SQLite tests and production MySQL schema compatibility.
- **Alternatives considered:** Removing SQLite/MySQL (would break offline CI tests without MongoDB Atlas credentials and diverge from the PRD baseline).
- **Impact:** All repositories, seed CLI (`npm run seed`), and session auth work identically across MongoDB, SQLite, and MySQL.
- **Date:** 2026-12-04
