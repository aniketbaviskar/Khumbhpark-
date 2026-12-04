# KumbhPark

Free community-owned private parking marketplace connecting Nashik Kumbh Mela 2027 visitors with verified local hosts.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`src/`)
- **Backend:** Node.js 24, Express 4, TypeScript (`backend/src/`)
- **Database:** MongoDB (`MONGODB_URI`), SQLite (`node:sqlite` local default), or MySQL (`mysql2` + `backend/src/db/schema.mysql.sql`)

## Requirements
- Node.js `>= 22.5` (tested on Node `v24.11.0`)
- npm

## Installation & Environment Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure secrets (`SESSION_SECRET`, `DB_CLIENT`, etc.).

## Running Locally
- **Seed Database (optional; server also auto-seeds if empty):**
  ```bash
  npm run seed
  ```
- **Backend API (`http://localhost:4000`):**
  ```bash
  npm run server
  ```
- **Frontend Dev Server (`http://localhost:3000`, proxies `/api` to `:4000`):**
  ```bash
  npm run dev
  ```
- **Production Build & Start:**
  ```bash
  npm run build
  npm start
  ```

## Testing & Verification
- **Typecheck:** `npm run lint`
- **Unit, Authz Matrix & Concurrency Tests:** `npm test`

## Documentation & API Contract
All architecture, database, security, validation, and API specifications live in `docs/`:
- [API Contract](docs/API_CONTRACT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE.md)
- [Security](docs/SECURITY.md)
- [Decisions](docs/DECISIONS.md)
- [TODO](docs/TODO.md)

## Project Structure
- `src/` — AI Studio React frontend + `src/services/apiClient.ts`
- `backend/src/` — Modular monolith (`config`, `db`, `models`, `repositories`, `services`, `controllers`, `routes`, `middlewares`, `validators`, `integrations`, `jobs`)
- `backend/tests/` — `unit/`, `integration/` (`authz-matrix`, `booking-concurrency`, `workflows`), `fixtures/`
- `docs/` — Persistent AI context and engineering docs
