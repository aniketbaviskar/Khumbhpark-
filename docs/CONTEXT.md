# KumbhPark — Project Context

- **Project name:** KumbhPark
- **Project purpose:** Free community-owned private parking marketplace connecting Nashik Kumbh Mela 2027 visitors with verified local hosts (driveways, plots, compounds). Zero online fees in Release 1; payment is settled offline directly between visitor and host.
- **Target users:**
  - **Visitor** (pilgrim/tourist): searches approved parking, submits time-slot booking requests, tracks status, cancels future bookings, reports issues.
  - **Parking Owner** (resident/shop/institution): registers, submits/edits/pauses/deletes listings, accepts/rejects booking requests, views visitor contact details only for their own requests.
  - **Admin** (operations volunteer/staff): moderates pending listings (approve/reject with mandatory reason), suspends/reactivates users and listings, overrides bookings with reason, resolves abuse reports, views append-only audit log and reports.
  - **Guest** (unauthenticated): browses home, search, public listing detail, help/FAQ, login/register.
- **Core modules:**
  1. Identity & Access (`auth`, `users`)
  2. Listing Management (`listings`)
  3. Search & Discovery (`search`, `areas`)
  4. Booking (`bookings` — transactional overlap + capacity enforcement)
  5. Moderation & Admin (`admin`)
  6. Audit (`audit_logs` — append-only, written in same transaction)
  7. Notifications (`notifications` — in-app P0 source of truth + async email adapter P1)
  8. Reporting & Support (`reports`, `help`)
- **Technology stack:**
  - Frontend: React 19, TypeScript, Vite 8, Tailwind CSS v4 (`src/`)
  - Backend: Node.js 24, Express 4, TypeScript (`backend/src/`)
  - Database: MySQL-compatible schema (`schema.mysql.sql`) with `DB_CLIENT=mysql` (`mysql2`) or built-in `node:sqlite` (`DB_CLIENT=sqlite`) for zero-setup local dev and automated tests.
- **Backend architecture:** Modular Monolith with strict module service boundaries, single-tenant R1 (`nashik-kumbh-2027`, tenant-ready `tenant_id` column), layered flow: `Routes -> Middlewares -> Controllers -> Services -> Repositories -> Database`.
- **Database:** Relational SQL (`users`, `areas`, `parking_spaces`, `bookings`, `audit_logs`, `abuse_reports`, `notifications`, `password_reset_tokens`, `login_attempts`).
- **Authentication strategy:** Email + salted password hash (`crypto.scryptSync` per NFR-07), signed `HttpOnly; SameSite=Lax` session cookie (`kp_session`) with 30-minute idle timeout (`FR-AUTH-06`), per-account + per-IP login rate limiting (`FR-AUTH-07`), and CSRF token validation on state-changing requests (`NFR-09`).
- **Authorization strategy:** 5-layer defense in depth (L1 Identity -> L2 Route RBAC -> L3 Ownership policy -> L4 Actor-scoped repositories -> L5 DB constraints).
- **Important integrations:** Managed MySQL (production), async email queue/worker interface (P1, non-blocking, dashboard remains P0 truth), optional external map link (P2).
- **Current implementation status:** Frontend complete (React + Vite); backend documentation and modular backend implementation in progress.
- **Current development phase:** Phase 0/1 — Foundations + Core MVP Marketplace.
- **Important constraints:**
  - Free product (no online payments, commissions, or billing in R1).
  - Nashik Kumbh 2027 single-tenant R1; isolate by ownership (`owner_id` / `visitor_id`).
  - Exact private address/access details and phone/email PII never exposed in public projections.
  - Zero double-booking under concurrency (`NFR-05`).
