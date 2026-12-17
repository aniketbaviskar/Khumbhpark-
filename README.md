# KumbhPark

Smart Parking Management System for Nashik–Trimbakeshwar Simhastha Kumbh Mela 2027 — connecting pilgrims and visitors with verified local parking hosts.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`src/`)
- **Backend:** Node.js 22+, Express 4, TypeScript (`backend/src/`)
- **Databases:** SQLite (`node:sqlite` local development), MongoDB (`mongodb` Atlas/ReplicaSet), or MySQL (`mysql2` + `backend/src/db/schema.mysql.sql`)
- **Payments:** Razorpay order/signature/webhook verification with automatic sandbox fallback in non-production environments
- **Media:** Signed Cloudinary direct uploads with magic-byte validation (legacy base64 fallback only when Cloudinary is unconfigured)

## Requirements
- Node.js `>= 22.0.0` (verified on Node `v26.15.0`)
- npm

## Installation & Local Setup
1. Install root and backend dependencies:
   ```bash
   npm install
   npm --prefix backend install
   ```
2. Copy `.env.example` to `.env` for local development (default uses SQLite at `./backend/data/kumbhpark.db`, `PORT=4000`, `APP_URL=http://localhost:3000`, `TENANT_ID=nashik-kumbh-2027`). Do not commit `.env`.

## Running Locally
- **Seed Database (optional; backend also auto-initializes and seeds if empty):**
  ```bash
  npm run seed
  ```
- **Backend API (`http://localhost:4000/`):**
  ```bash
  npm --prefix backend run server
  ```
- **Frontend Dev Server (`http://localhost:3000/`, proxies `/api` to `:4000`):**
  ```bash
  npm run dev
  ```
- **Production Build & Start:**
  ```bash
  npm run build
  npm start
  ```

## Verification & Testing
- **TypeScript Check:** `npm run lint`
- **Production Frontend Build:** `npm run build`
- **Unit, Integration, Authz Matrix & Concurrency Tests:** `npm test`

## Key Features & Roles
- **Public & Discovery:** Homepage, interactive OSM parking map & list search (`/find-parking`), listing details (`/parking/:id`), Help & Safety (`/help`), About (`/about`), How It Works (`/how-it-works`), Contact (`/contact`), Terms (`/terms`), Privacy (`/privacy`).
- **Visitor (`/dashboard`):** Registration/login, time-window & vehicle-category quote, atomic booking with duplicate-vehicle prevention, sandbox/Razorpay payment & refund on cancel, QR check-in token, time extension (unpaid bookings), verified reviews, profile & deletion request.
- **Owner (`/owner`):** Multi-step listing registration/edit (`/owner/listings/new`, `/owner/listings/:id/edit`), schedule & blocked dates, pause/resume, booking accept/reject, QR check-in & check-out, earnings/commission/payout tracking, ownership & authority document submission.
- **Admin (`/admin`):** Listing moderation, document verification, capacity overrides, user/listing suspension & admin promotion, booking overrides, abuse reports, support inbox, platform commission/tax/hold settings, owner payout settlements, CSV exports, and append-only audit logs.

## Documentation
- [API Contract](docs/API_CONTRACT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE.md)
- [Security Controls](docs/SECURITY.md)
- [Deployment & Operations](docs/DEPLOYMENT.md)
- [Testing Strategy](docs/TESTING.md)
