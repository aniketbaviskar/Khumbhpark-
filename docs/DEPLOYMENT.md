# KumbhPark — Deployment & Operations

## Environment Variables (see `.env.example`)
- `NODE_ENV`: `development` | `test` | `production`
- `PORT`: Backend HTTP port (default `4000`; Vite dev proxies `/api` to backend)
- `APP_URL`: Frontend origin for CORS (e.g. `http://localhost:3000` in dev, HTTPS origin in prod)
- `SESSION_SECRET`: 32+ char secret for HMAC session cookies and CSRF tokens (required in prod)
- `DB_CLIENT`: `mongodb` (auto-selected when `MONGODB_URI` is set), `sqlite` (local dev/tests), or `mysql` (managed MySQL)
- `MONGODB_URI`, `MONGODB_DB_NAME`, `SEED_DEMO_PASSWORD`: MongoDB Atlas/connection string & seed password when using MongoDB
- `DB_PATH`: SQLite file path when `DB_CLIENT=sqlite` (default `./backend/data/kumbhpark.db`)
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`: MySQL connection settings when `DB_CLIENT=mysql`
- `TENANT_ID`: Default `'nashik-kumbh-2027'`
- `SESSION_IDLE_TIMEOUT_MS`: Default `1800000` (30 minutes)
- `BOOKING_EXPIRY_HOURS`: Default `24` (auto-expiry window for stale pending requests)
- `EMAIL_PROVIDER`: `console` (dev) or SMTP/HTTP API (prod)

## Development Setup
1. Copy `.env.example` to `.env` and fill secrets (`SESSION_SECRET`, etc.).
2. Install dependencies: `npm install`.
3. Run backend + frontend dev servers:
   - Backend API: `npm run server` (port `4000`)
   - Frontend Vite: `npm run dev` (port `3000`, proxies `/api` -> `http://localhost:4000`)
4. Run tests: `npm test`.

## Production Build & Start
- Build frontend & backend: `npm run build`
- Start production server (serves API + built `dist/` static assets behind edge TLS/WAF/LB): `npm start`
- Health check endpoint: `GET /api/v1/health` (verifies DB connectivity; returns `503` if DB unreachable).
- Logging: Structured JSON logs to stdout (`requestId`, `tenantId`, `userId`, `role`, `method`, `path`, `status`, `durationMs` — zero PII/passwords/tokens).
