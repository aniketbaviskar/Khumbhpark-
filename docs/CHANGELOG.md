# KumbhPark — Changelog

## [2026-12-04]
### Added
- Created `/docs` AI context documentation system (`CONTEXT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`, `BUSINESS_RULES.md`, `SECURITY.md`, `ERROR_HANDLING.md`, `VALIDATION.md`, `TESTING.md`, `DEPLOYMENT.md`, `CHANGELOG.md`, `TODO.md`).
- Implemented modular monolith backend under `backend/src/` (config, DB adapter for MySQL & SQLite, seed, models, repositories, services, controllers, routes, middlewares, validators, async email queue, and booking auto-expiry job).
- Added unit, authz matrix, end-to-end workflow, and 50-request booking concurrency tests under `backend/tests/`.
- Added `/api` proxy in `vite.config.ts`, complete `src/services/apiClient.ts`, optional webhook email delivery in `backend/src/integrations/emailQueue.ts`, `docs/MEMORY.md`, and updated `.env.example`, `.gitignore`, `package.json`, and `README.md`.
- Added MongoDB driver (`mongodb`) adapter (`DB_CLIENT=mongodb`, auto-enabled when `MONGODB_URI` is set) across `database.ts`, all 6 repositories, `auth.ts`, and `seed.ts`.
- Added `npm run seed` (`backend/src/db/seedCli.ts`, `backend/package.json`) with `SEED_DEMO_PASSWORD` support and cwd-independent path resolution.
- Migrated `src/services/kumbhparkStore.tsx` and React pages to live `/api/v1` backend persistence via `src/services/apiClient.ts`.
- Verified live `backend/src/server.ts` startup, DB seeding, auth/RBAC/validation HTTP flows, `npm run lint`, `npm test` (14/14), and `npm run build`.
