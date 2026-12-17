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
  preferred_language ENUM('en', 'mr', 'hi') NOT NULL DEFAULT 'en',
  session_version INT NOT NULL DEFAULT 1,
  last_login_at VARCHAR(40) NULL,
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
  workflow_stage VARCHAR(32) NOT NULL DEFAULT 'pending_verification',
  verification_tier VARCHAR(32) NOT NULL DEFAULT 'pending',
  owner_name VARCHAR(120) NULL,
  contact_phone VARCHAR(20) NULL,
  state VARCHAR(80) NULL DEFAULT 'Maharashtra',
  district VARCHAR(80) NULL DEFAULT 'Nashik',
  city VARCHAR(80) NULL DEFAULT 'Nashik',
  full_address TEXT NULL,
  pin_code VARCHAR(12) NULL,
  property_type VARCHAR(32) NULL DEFAULT 'residential',
  car_capacity INT NOT NULL DEFAULT 0,
  bike_capacity INT NOT NULL DEFAULT 0,
  suv_capacity INT NOT NULL DEFAULT 0,
  other_categories_json TEXT NULL,
  min_hours INT NOT NULL DEFAULT 1,
  max_hours INT NOT NULL DEFAULT 24,
  pricing_json TEXT NULL,
  facilities_json TEXT NULL,
  availability_json TEXT NULL,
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
  qr_token VARCHAR(128) NULL,
  checked_in_at VARCHAR(40) NULL,
  checked_out_at VARCHAR(40) NULL,
  payment_status VARCHAR(24) NOT NULL DEFAULT 'pending',
  commission_inr INT NOT NULL DEFAULT 0,
  net_owner_inr INT NOT NULL DEFAULT 0,
  vehicle_category VARCHAR(24) NULL DEFAULT 'car',
  billable_hours INT NOT NULL DEFAULT 1,
  hold_expires_at VARCHAR(40) NULL,
  pricing_snapshot_json TEXT NULL,
  extended_count INT NOT NULL DEFAULT 0,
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

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  applied_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS owner_profiles (
  user_id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  property_type ENUM('residential', 'commercial', 'society', 'open_plot') NOT NULL DEFAULT 'residential',
  kyc_status ENUM('pending', 'verified', 'rejected') NOT NULL DEFAULT 'pending',
  payout_upi VARCHAR(120) NULL,
  payout_account_note VARCHAR(255) NULL,
  bank_account_last4 VARCHAR(8) NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_owner_profile_user FOREIGN KEY (user_id) REFERENCES users(id),
  KEY idx_owner_profiles_tenant_kyc (tenant_id, kyc_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS parking_documents (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  parking_id VARCHAR(64) NOT NULL,
  owner_id VARCHAR(64) NOT NULL,
  doc_type ENUM('ownership', 'authority_approval', 'identity') NOT NULL,
  doc_label VARCHAR(150) NOT NULL,
  file_ref VARCHAR(512) NOT NULL,
  verification_status ENUM('pending', 'verified', 'rejected') NOT NULL DEFAULT 'pending',
  reviewed_by VARCHAR(64) NULL,
  reviewed_at VARCHAR(40) NULL,
  notes TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_parking_docs_space FOREIGN KEY (parking_id) REFERENCES parking_spaces(id),
  CONSTRAINT fk_parking_docs_owner FOREIGN KEY (owner_id) REFERENCES users(id),
  CONSTRAINT fk_parking_docs_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id),
  KEY idx_parking_docs_listing (tenant_id, parking_id, verification_status),
  KEY idx_parking_docs_owner (tenant_id, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_settings (
  tenant_id VARCHAR(64) PRIMARY KEY,
  commission_bps INT NOT NULL DEFAULT 1000,
  tax_bps INT NOT NULL DEFAULT 0,
  booking_hold_minutes INT NOT NULL DEFAULT 15,
  cancellation_free_hours INT NOT NULL DEFAULT 4,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  booking_id VARCHAR(64) NOT NULL,
  visitor_id VARCHAR(64) NOT NULL,
  provider ENUM('razorpay', 'upi', 'sandbox') NOT NULL,
  provider_order_id VARCHAR(128) NOT NULL,
  provider_payment_id VARCHAR(128) NULL,
  base_amount_inr INT NOT NULL,
  commission_inr INT NOT NULL DEFAULT 0,
  tax_inr INT NOT NULL DEFAULT 0,
  total_amount_inr INT NOT NULL,
  currency VARCHAR(8) NOT NULL DEFAULT 'INR',
  status ENUM('created', 'authorized', 'captured', 'failed', 'refunded') NOT NULL DEFAULT 'created',
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT fk_payments_visitor FOREIGN KEY (visitor_id) REFERENCES users(id),
  KEY idx_payments_booking (tenant_id, booking_id, status),
  KEY idx_payments_order (provider_order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS owner_payouts (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  owner_id VARCHAR(64) NOT NULL,
  amount_inr INT NOT NULL,
  status ENUM('pending', 'completed', 'failed') NOT NULL DEFAULT 'pending',
  reference_note VARCHAR(255) NULL,
  created_at VARCHAR(40) NOT NULL,
  settled_at VARCHAR(40) NULL,
  CONSTRAINT fk_payouts_owner FOREIGN KEY (owner_id) REFERENCES users(id),
  KEY idx_owner_payouts_owner (tenant_id, owner_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  parking_id VARCHAR(64) NOT NULL,
  booking_id VARCHAR(64) NOT NULL,
  visitor_id VARCHAR(64) NOT NULL,
  visitor_name VARCHAR(120) NOT NULL,
  rating TINYINT NOT NULL,
  comment TEXT NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_reviews_booking (tenant_id, booking_id),
  CONSTRAINT fk_reviews_space FOREIGN KEY (parking_id) REFERENCES parking_spaces(id),
  CONSTRAINT fk_reviews_booking FOREIGN KEY (booking_id) REFERENCES bookings(id),
  CONSTRAINT fk_reviews_visitor FOREIGN KEY (visitor_id) REFERENCES users(id),
  KEY idx_reviews_parking (tenant_id, parking_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_messages (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  reference_code VARCHAR(32) NOT NULL,
  user_id VARCHAR(64) NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  topic ENUM('booking', 'partner', 'complaint', 'other') NOT NULL,
  message TEXT NOT NULL,
  status ENUM('open', 'in_progress', 'resolved') NOT NULL DEFAULT 'open',
  resolution_note TEXT NULL,
  resolved_by VARCHAR(64) NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_support_reference (reference_code),
  KEY idx_support_messages_status (tenant_id, status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS visitors (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  default_vehicle_number VARCHAR(32) NULL,
  preferred_language ENUM('en', 'mr', 'hi') NOT NULL DEFAULT 'en',
  status ENUM('active', 'suspended', 'deleted') NOT NULL DEFAULT 'active',
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_visitors_user (tenant_id, user_id),
  UNIQUE KEY uq_visitors_email (tenant_id, email),
  CONSTRAINT fk_visitors_user FOREIGN KEY (user_id) REFERENCES users(id),
  KEY idx_visitors_status (tenant_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  title VARCHAR(180) NOT NULL,
  category ENUM('shahi_snan', 'parvani', 'procession', 'advisory') NOT NULL,
  event_date VARCHAR(16) NOT NULL,
  start_time VARCHAR(8) NOT NULL,
  end_time VARCHAR(8) NOT NULL,
  location_area VARCHAR(100) NOT NULL,
  description TEXT NOT NULL,
  expected_crowd_level ENUM('moderate', 'high', 'extreme') NOT NULL,
  parking_advisory TEXT NOT NULL,
  status ENUM('scheduled', 'active', 'completed', 'cancelled') NOT NULL DEFAULT 'scheduled',
  created_by VARCHAR(64) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_events_title_date (tenant_id, title, event_date),
  KEY idx_events_status_date (tenant_id, status, event_date),
  KEY idx_events_area (tenant_id, location_area)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS feedback (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  author_name VARCHAR(120) NOT NULL,
  author_email VARCHAR(255) NOT NULL,
  role ENUM('visitor', 'owner', 'admin') NOT NULL,
  category ENUM('general', 'parking_experience', 'app_ux', 'safety', 'bug_report') NOT NULL,
  rating TINYINT NOT NULL,
  subject VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  booking_ref VARCHAR(40) NULL,
  status ENUM('new', 'reviewed', 'resolved') NOT NULL DEFAULT 'new',
  admin_note TEXT NULL,
  reviewed_by VARCHAR(64) NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  CONSTRAINT fk_feedback_user FOREIGN KEY (user_id) REFERENCES users(id),
  KEY idx_feedback_user (tenant_id, user_id, created_at),
  KEY idx_feedback_status (tenant_id, status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
