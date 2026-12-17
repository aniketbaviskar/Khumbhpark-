# KumbhPark — Deployment & Operations

## Environment Variables (see `.env.example`)
- `NODE_ENV`: `development` | `test` | `production`
- `PORT`: Backend HTTP port (default `4000`; Vite dev proxies `/api` to backend)
- `APP_URL`: Frontend origin for CORS (e.g. `http://localhost:3000` in dev, HTTPS origin in prod)
- `SESSION_SECRET`: 32+ char secret for HMAC session cookies and CSRF tokens (required in prod)
- `DB_CLIENT`: `mongodb` (auto-selected when `MONGODB_URI` is set), `sqlite` (local dev/tests only; blocked in `NODE_ENV=production` unless `ALLOW_SQLITE_IN_PROD=true`), or `mysql` (managed MySQL)
- `MONGODB_URI`, `MONGODB_DB_NAME`, `SEED_DEMO_PASSWORD`: MongoDB Atlas/connection string & seed password when using MongoDB
- `DB_PATH`: SQLite file path when `DB_CLIENT=sqlite` (default `./backend/data/kumbhpark.db`, resolved relative to repo root)
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`: MySQL connection settings when `DB_CLIENT=mysql`
- `CORS_ORIGINS`: Comma-separated production allowed origins (in addition to `APP_URL` and `https://khumbhpark.vercel.app`)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: Required for live Razorpay checkout & HMAC webhook verification in production (sandbox disabled in `NODE_ENV=production`)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER_MODE`: Optional signed image upload credentials
- `TENANT_ID`: Default `'nashik-kumbh-2027'`
- `SESSION_IDLE_TIMEOUT_MS`: Default `1800000` (30 minutes)
- `BOOKING_EXPIRY_HOURS`: Default `24` (auto-expiry window for stale pending requests)
- `EMAIL_PROVIDER`: `console` (dev), `webhook`, or `disabled`

## Development Setup
1. Copy `.env.example` to `.env` for local development (never commit `.env`).
2. Install dependencies: `npm install && npm --prefix backend install`.
3. Run backend + frontend dev servers:
   - Backend API: `npm --prefix backend run server` (port `4000`)
   - Frontend Vite: `npm run dev` (port `3000`, proxies `/api` -> `http://localhost:4000`)
4. Run tests: `npm test`.

## Production Deployment Architecture
- **Frontend (Vercel):** Uses `vercel.json` to rewrite `/api/:path*` to the backend host and serve SPA fallback `/index.html`.
- **Backend (Render / Node 22+):** Uses `render.yaml` (`rootDir: backend`, `npm install`, `npm start`, health check `/api/v1/health`).
- **Backups & Recovery:** Configure automated MongoDB Atlas snapshots or managed MySQL point-in-time backups before production launch. Do not rely on ephemeral container SQLite storage in production.
