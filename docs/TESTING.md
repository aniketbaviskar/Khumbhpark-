# KumbhPark — Testing Strategy

Derived from PRD Section 12 (`NFR-05`, `NFR-13`, `NFR-21`) and Architecture PDF Page 5 (`CI/CD Pipeline`).

## Test Pyramid (`backend/tests/`)
1. **Unit Tests (`backend/tests/unit/`):**
   - Validation rules (10-digit Indian phone boundary 9/10/11, password length >= 8, `pricePerHour > 0`, `capacity > 0`, future IST slot, `end > start`).
   - Password hashing & timing-safe verification; signed session cookie & idle expiry; overlap interval math (adjacent slots allowed, overlapping blocked).
2. **Integration & Authorization Matrix Tests (`backend/tests/integration/`):**
   - **Auth & Security:** Registration duplicate email (`409`), admin self-registration blocked (`403`), login lockout after 5 failures (`429`), CSRF enforcement (`403`), idle timeout (`401`).
   - **Authz Matrix (`NFR-13`):** Every protected endpoint tested across `guest`, `visitor`, `owner` (self vs other owner), and `admin`.
   - **Listing Lifecycle:** Submit (`pending`) -> hidden publicly (`404`) -> admin approve -> visible -> material edit returns to `pending` -> pause hides from search -> delete blocked with active future booking (`409`).
   - **PII Isolation:** Public search/detail never exposes owner phone/email; visitor sees host phone only when `accepted`; owner sees visitor phone only for own listing's bookings.
   - **Admin & Audit:** Rejection without reason blocked (`422`); audit trail records actor, action, old/new, reason.
3. **Booking Concurrency Test (`NFR-05`):**
   - Fire 50 parallel booking requests against a listing with capacity `N` for an overlapping window; verify exact `N` bookings persist, zero excess over capacity, and remaining requests receive `409 Conflict`.

## Commands
- `npm run lint` — TypeScript typecheck across frontend and backend (`tsc --noEmit`).
- `npm run build` — Production Vite bundle build (`dist/`).
- `npm test` — Runs all unit, integration, authz matrix, concurrency, media, MongoDB readiness, and marketplace tests (`tsx --test`).
