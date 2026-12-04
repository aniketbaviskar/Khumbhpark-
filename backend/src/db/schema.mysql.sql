-- KumbhPark Production MySQL 8+ Schema (Single-Tenant R1, Tenant-Ready)

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('visitor', 'owner', 'admin') NOT NULL,
  status ENUM('active', 'suspended', 'deleted') NOT NULL DEFAULT 'active',
  default_vehicle_number VARCHAR(32) NULL,
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_users_tenant_email (tenant_id, email),
  KEY idx_users_tenant_role_status (tenant_id, role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS areas (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  name VARCHAR(100) NOT NULL,
  zone_note VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  KEY idx_areas_tenant_active (tenant_id, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS parking_spaces (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  owner_id VARCHAR(64) NOT NULL,
  title VARCHAR(150) NOT NULL,
  area VARCHAR(100) NOT NULL,
  landmark_note VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  vehicle_type ENUM('car', 'bike', 'both') NOT NULL,
  price_per_hour INT NOT NULL,
  capacity INT NOT NULL,
  status ENUM('pending', 'approved', 'rejected', 'removed') NOT NULL DEFAULT 'pending',
  available TINYINT(1) NOT NULL DEFAULT 1,
  suspended_by_admin TINYINT(1) NOT NULL DEFAULT 0,
  rejection_reason TEXT NULL,
  approx_lat DOUBLE NULL,
  approx_lng DOUBLE NULL,
  photos_json MEDIUMTEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_spaces_owner FOREIGN KEY (owner_id) REFERENCES users(id),
  CONSTRAINT chk_spaces_price CHECK (price_per_hour > 0),
  CONSTRAINT chk_spaces_capacity CHECK (capacity > 0),
  KEY idx_spaces_public (tenant_id, status, available, suspended_by_admin),
  KEY idx_spaces_area (tenant_id, area),
  KEY idx_spaces_owner (tenant_id, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  reference_code VARCHAR(32) NOT NULL,
  parking_id VARCHAR(64) NOT NULL,
  visitor_id VARCHAR(64) NOT NULL,
  booking_date CHAR(10) NOT NULL,
  start_time CHAR(5) NOT NULL,
  end_time CHAR(5) NOT NULL,
  vehicle_number VARCHAR(32) NOT NULL,
  status ENUM('pending', 'accepted', 'rejected', 'cancelled', 'expired', 'completed') NOT NULL DEFAULT 'pending',
  estimated_amount_inr INT NOT NULL,
  decision_reason TEXT NULL,
  flagged_for_admin_review TINYINT(1) NOT NULL DEFAULT 0,
  idempotency_key VARCHAR(128) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  decided_at VARCHAR(40) NULL,
  UNIQUE KEY uq_bookings_reference (reference_code),
  UNIQUE KEY uq_bookings_idempotency (tenant_id, idempotency_key),
  CONSTRAINT fk_bookings_space FOREIGN KEY (parking_id) REFERENCES parking_spaces(id),
  CONSTRAINT fk_bookings_visitor FOREIGN KEY (visitor_id) REFERENCES users(id),
  KEY idx_bookings_overlap (parking_id, booking_date, status, start_time, end_time),
  KEY idx_bookings_visitor (tenant_id, visitor_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  actor_id VARCHAR(64) NOT NULL,
  actor_name VARCHAR(120) NOT NULL,
  actor_role VARCHAR(20) NOT NULL,
  action VARCHAR(80) NOT NULL,
  target_type ENUM('user', 'listing', 'booking', 'report', 'system') NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  target_label VARCHAR(200) NOT NULL,
  old_value VARCHAR(255) NULL,
  new_value VARCHAR(255) NULL,
  reason TEXT NULL,
  timestamp VARCHAR(40) NOT NULL,
  KEY idx_audit_tenant_ts (tenant_id, timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS abuse_reports (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  target_type ENUM('listing', 'user') NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  target_label VARCHAR(200) NOT NULL,
  reporter_ids_json TEXT NOT NULL,
  reasons_json TEXT NOT NULL,
  report_count INT NOT NULL DEFAULT 1,
  status ENUM('open', 'reviewed', 'closed') NOT NULL DEFAULT 'open',
  resolution_note TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  KEY idx_reports_target (tenant_id, target_type, target_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  variant ENUM('info', 'success', 'warning', 'error') NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id),
  KEY idx_notifications_user (tenant_id, user_id, is_read, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key VARCHAR(255) PRIMARY KEY,
  failures_json TEXT NOT NULL,
  locked_until BIGINT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash VARCHAR(128) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  expires_at BIGINT NOT NULL,
  used_at BIGINT NULL,
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
