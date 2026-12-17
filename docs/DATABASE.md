# KumbhPark — Database Design

Derived from PRD Section 14, Architecture PDF Page 2 & Page 4, and frontend `src/types.ts`.

## Tenancy & Zones
- **Platform Data:** `users`, `areas`, `audit_logs`, `abuse_reports`, `notifications`, `password_reset_tokens`, `login_attempts`
- **Ownership-Scoped Data:** `parking_spaces` (`owner_id`), `bookings` (`visitor_id`, `parking_id`)
- Every core table carries `tenant_id` (default `'nashik-kumbh-2027'`).

## Entities & Columns

### 1. `users`
- `id` VARCHAR(64) PK
- `tenant_id` VARCHAR(64) NOT NULL
- `name` VARCHAR(120) NOT NULL
- `email` VARCHAR(255) NOT NULL (UNIQUE per tenant, stored lowercase)
- `phone` VARCHAR(20) NOT NULL
- `password_hash` VARCHAR(255) NOT NULL (`scrypt` salt:hash; never returned in API responses)
- `role` ENUM('visitor','owner','admin') NOT NULL
- `status` ENUM('active','suspended','deleted') NOT NULL DEFAULT 'active'
- `default_vehicle_number` VARCHAR(32) NULL
- `created_at` DATETIME NOT NULL
- **Indexes:** `UNIQUE(tenant_id, email)`, `INDEX(tenant_id, role, status)`

### 2. `areas`
- `id` VARCHAR(64) PK
- `tenant_id` VARCHAR(64) NOT NULL
- `name` VARCHAR(100) NOT NULL
- `zone_note` VARCHAR(255) NOT NULL
- `active` BOOLEAN NOT NULL DEFAULT TRUE

### 3. `parking_spaces`
- `id` VARCHAR(64) PK
- `tenant_id` VARCHAR(64) NOT NULL
- `owner_id` VARCHAR(64) NOT NULL FK -> `users(id)`
- `title` VARCHAR(150) NOT NULL
- `area` VARCHAR(100) NOT NULL
- `landmark_note` VARCHAR(255) NOT NULL
- `description` TEXT NOT NULL (<= 1000 chars)
- `vehicle_type` ENUM('car','bike','both') NOT NULL
- `price_per_hour` INT NOT NULL (> 0)
- `capacity` INT NOT NULL (> 0)
- `status` ENUM('pending','approved','rejected','removed') NOT NULL DEFAULT 'pending'
- `available` BOOLEAN NOT NULL DEFAULT TRUE
- `suspended_by_admin` BOOLEAN NOT NULL DEFAULT FALSE
- `rejection_reason` TEXT NULL
- `approx_lat` DOUBLE NULL
- `approx_lng` DOUBLE NULL
- `photos_json` TEXT NULL (JSON array of max 3 `ParkingPhoto` metadata/data URLs)
- `created_at` DATETIME NOT NULL
- `updated_at` DATETIME NOT NULL
- **Indexes:** `INDEX(tenant_id, status, available, suspended_by_admin)`, `INDEX(tenant_id, area)`, `INDEX(tenant_id, owner_id)`

### 4. `bookings`
- `id` VARCHAR(64) PK
- `tenant_id` VARCHAR(64) NOT NULL
- `reference_code` VARCHAR(32) NOT NULL UNIQUE
- `parking_id` VARCHAR(64) NOT NULL FK -> `parking_spaces(id)`
- `visitor_id` VARCHAR(64) NOT NULL FK -> `users(id)`
- `booking_date` CHAR(10) NOT NULL (`YYYY-MM-DD` IST)
- `start_time` CHAR(5) NOT NULL (`HH:MM`)
- `end_time` CHAR(5) NOT NULL (`HH:MM`)
- `vehicle_number` VARCHAR(32) NOT NULL
- `status` ENUM('pending','accepted','rejected','cancelled','expired','completed') NOT NULL DEFAULT 'pending'
- `estimated_amount_inr` INT NOT NULL
- `decision_reason` TEXT NULL
- `flagged_for_admin_review` BOOLEAN NOT NULL DEFAULT FALSE
- `idempotency_key` VARCHAR(128) NOT NULL
- `created_at` DATETIME NOT NULL
- `decided_at` DATETIME NULL
- **Indexes:** `UNIQUE(tenant_id, idempotency_key)`, `INDEX(parking_id, booking_date, status, start_time, end_time)`, `INDEX(tenant_id, visitor_id)`

### 5. `audit_logs` (Append-Only)
- `id` VARCHAR(64) PK
- `tenant_id` VARCHAR(64) NOT NULL
- `actor_id` VARCHAR(64) NOT NULL
- `actor_name` VARCHAR(120) NOT NULL
- `actor_role` VARCHAR(20) NOT NULL
- `action` VARCHAR(80) NOT NULL
- `target_type` ENUM('user','listing','booking','report','system') NOT NULL
- `target_id` VARCHAR(64) NOT NULL
- `target_label` VARCHAR(200) NOT NULL
- `old_value` VARCHAR(255) NULL
- `new_value` VARCHAR(255) NULL
- `reason` TEXT NULL
- `timestamp` DATETIME NOT NULL
- **Indexes:** `INDEX(tenant_id, timestamp)`

### 6. `abuse_reports`
- `id` VARCHAR(64) PK
- `tenant_id` VARCHAR(64) NOT NULL
- `target_type` ENUM('listing','user') NOT NULL
- `target_id` VARCHAR(64) NOT NULL
- `target_label` VARCHAR(200) NOT NULL
- `reporter_ids_json` TEXT NOT NULL
- `reasons_json` TEXT NOT NULL
- `report_count` INT NOT NULL DEFAULT 1
- `status` ENUM('open','reviewed','closed') NOT NULL DEFAULT 'open'
- `resolution_note` TEXT NULL
- `created_at` DATETIME NOT NULL
- `updated_at` DATETIME NOT NULL

### 7. `notifications`
- `id` VARCHAR(64) PK
- `tenant_id` VARCHAR(64) NOT NULL
- `user_id` VARCHAR(64) NOT NULL FK -> `users(id)`
- `title` VARCHAR(180) NOT NULL
- `message` TEXT NOT NULL
- `variant` ENUM('info','success','warning','error') NOT NULL
- `is_read` BOOLEAN NOT NULL DEFAULT FALSE
- `created_at` DATETIME NOT NULL
- **Indexes:** `INDEX(user_id, is_read, created_at)`

### 8. `login_attempts` & `password_reset_tokens`
- `login_attempts`: `attempt_key` PK (`ip:<ip>` or `email:<email>`), `failures_json` TEXT, `locked_until` BIGINT NULL
- `password_reset_tokens`: `token_hash` PK, `user_id` VARCHAR(64), `expires_at` BIGINT, `used_at` BIGINT NULL

## Soft Deletion & Audit Rules
- **Users:** Soft-deleted & anonymized (`status='deleted'`, `name='Deleted User'`, `email='deleted_<id>@anonymised.local'`, `phone='0000000000'`) when no active future accepted bookings exist; user's listings set to `status='removed', available=false`.
- **Listings:** Soft-removed (`status='removed', available=false`) when no active future accepted bookings exist.

### 9. Phase 3–6 Extensions (`schema.sqlite.sql`, `schema.mysql.sql`, `migrations.ts`, `database.ts`)
- `owner_profiles`: Partner property type, KYC status, masked UPI (`payout_upi`), `bank_account_last4`, `payout_account_note`.
- `parking_documents`: Ownership, authority approval, and identity verification documents with reviewer status.
- `platform_settings`: Per-tenant `commission_bps`, `tax_bps`, `booking_hold_minutes`, `cancellation_free_hours`.
- `payments`: `razorpay`/`upi`/`sandbox` orders, captured payment IDs, base/commission/tax/total amounts, refund status.
- `owner_payouts`: Recorded payout settlements with UTR/reference notes.
- `media_assets`: Signed Cloudinary upload authorizations, attachment expiry, and orphan cleanup lifecycle.
- `reviews`: Verified visitor reviews (`UNIQUE(tenant_id, booking_id)`).
- `support_messages`: Public contact/complaint tickets (`KP-SUP-...`) with admin workflow status.
- `schema_migrations`: Idempotent migration tracking across SQLite, MySQL, and MongoDB.
- **Audit Logs:** Strictly append-only; no update or delete repository methods exist.
