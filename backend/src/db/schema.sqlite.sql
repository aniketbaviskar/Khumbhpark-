-- KumbhPark SQLite Schema (Local Development & Automated Testing)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('visitor', 'owner', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'deleted')),
  default_vehicle_number TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'mr', 'hi')),
  session_version INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, email)
);

CREATE INDEX IF NOT EXISTS idx_users_tenant_role_status ON users (tenant_id, role, status);

CREATE TABLE IF NOT EXISTS areas (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  zone_note TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_areas_tenant_active ON areas (tenant_id, active);

CREATE TABLE IF NOT EXISTS parking_spaces (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  area TEXT NOT NULL,
  landmark_note TEXT NOT NULL,
  description TEXT NOT NULL,
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('car', 'bike', 'both')),
  price_per_hour INTEGER NOT NULL CHECK (price_per_hour > 0),
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'removed')),
  available INTEGER NOT NULL DEFAULT 1,
  suspended_by_admin INTEGER NOT NULL DEFAULT 0,
  rejection_reason TEXT,
  approx_lat REAL,
  approx_lng REAL,
  photos_json TEXT,
  workflow_stage TEXT NOT NULL DEFAULT 'pending_verification',
  verification_tier TEXT NOT NULL DEFAULT 'pending',
  owner_name TEXT,
  contact_phone TEXT,
  state TEXT DEFAULT 'Maharashtra',
  district TEXT DEFAULT 'Nashik',
  city TEXT DEFAULT 'Nashik',
  full_address TEXT,
  pin_code TEXT,
  property_type TEXT DEFAULT 'residential',
  car_capacity INTEGER DEFAULT 0,
  bike_capacity INTEGER DEFAULT 0,
  suv_capacity INTEGER DEFAULT 0,
  other_categories_json TEXT,
  min_hours INTEGER DEFAULT 1,
  max_hours INTEGER DEFAULT 24,
  pricing_json TEXT,
  facilities_json TEXT,
  availability_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_spaces_public ON parking_spaces (tenant_id, status, available, suspended_by_admin);
CREATE INDEX IF NOT EXISTS idx_spaces_area ON parking_spaces (tenant_id, area);
CREATE INDEX IF NOT EXISTS idx_spaces_owner ON parking_spaces (tenant_id, owner_id);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  reference_code TEXT NOT NULL UNIQUE,
  parking_id TEXT NOT NULL REFERENCES parking_spaces(id),
  visitor_id TEXT NOT NULL REFERENCES users(id),
  booking_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  vehicle_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled', 'expired', 'completed')),
  estimated_amount_inr INTEGER NOT NULL,
  decision_reason TEXT,
  flagged_for_admin_review INTEGER NOT NULL DEFAULT 0,
  idempotency_key TEXT NOT NULL,
  qr_token TEXT,
  checked_in_at TEXT,
  checked_out_at TEXT,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  commission_inr INTEGER NOT NULL DEFAULT 0,
  net_owner_inr INTEGER NOT NULL DEFAULT 0,
  vehicle_category TEXT DEFAULT 'car',
  billable_hours INTEGER DEFAULT 1,
  hold_expires_at TEXT,
  pricing_snapshot_json TEXT,
  extended_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  decided_at TEXT,
  UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_bookings_overlap ON bookings (parking_id, booking_date, status, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_bookings_visitor ON bookings (tenant_id, visitor_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('user', 'listing', 'booking', 'report', 'system')),
  target_id TEXT NOT NULL,
  target_label TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  reason TEXT,
  timestamp TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_tenant_ts ON audit_logs (tenant_id, timestamp);

CREATE TABLE IF NOT EXISTS abuse_reports (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('listing', 'user')),
  target_id TEXT NOT NULL,
  target_label TEXT NOT NULL,
  reporter_ids_json TEXT NOT NULL,
  reasons_json TEXT NOT NULL,
  report_count INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'closed')),
  resolution_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reports_target ON abuse_reports (tenant_id, target_type, target_id, status);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  variant TEXT NOT NULL CHECK (variant IN ('info', 'success', 'warning', 'error')),
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (tenant_id, user_id, is_read, created_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key TEXT PRIMARY KEY,
  failures_json TEXT NOT NULL,
  locked_until INTEGER
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS owner_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  tenant_id TEXT NOT NULL,
  property_type TEXT NOT NULL DEFAULT 'residential' CHECK (property_type IN ('residential', 'commercial', 'society', 'open_plot')),
  kyc_status TEXT NOT NULL DEFAULT 'pending' CHECK (kyc_status IN ('pending', 'verified', 'rejected')),
  payout_upi TEXT,
  payout_account_note TEXT,
  bank_account_last4 TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_owner_profiles_tenant_kyc ON owner_profiles (tenant_id, kyc_status);

CREATE TABLE IF NOT EXISTS parking_documents (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  parking_id TEXT NOT NULL REFERENCES parking_spaces(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  doc_type TEXT NOT NULL CHECK (doc_type IN ('ownership', 'authority_approval', 'identity')),
  doc_label TEXT NOT NULL,
  file_ref TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_parking_docs_listing ON parking_documents (tenant_id, parking_id, verification_status);
CREATE INDEX IF NOT EXISTS idx_parking_docs_owner ON parking_documents (tenant_id, owner_id);

CREATE TABLE IF NOT EXISTS platform_settings (
  tenant_id TEXT PRIMARY KEY,
  commission_bps INTEGER NOT NULL DEFAULT 1000 CHECK (commission_bps >= 0 AND commission_bps <= 5000),
  tax_bps INTEGER NOT NULL DEFAULT 0 CHECK (tax_bps >= 0 AND tax_bps <= 3000),
  booking_hold_minutes INTEGER NOT NULL DEFAULT 15 CHECK (booking_hold_minutes > 0),
  cancellation_free_hours INTEGER NOT NULL DEFAULT 4 CHECK (cancellation_free_hours >= 0),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  visitor_id TEXT NOT NULL REFERENCES users(id),
  provider TEXT NOT NULL CHECK (provider IN ('razorpay', 'upi', 'sandbox')),
  provider_order_id TEXT NOT NULL,
  provider_payment_id TEXT,
  base_amount_inr INTEGER NOT NULL CHECK (base_amount_inr >= 0),
  commission_inr INTEGER NOT NULL DEFAULT 0 CHECK (commission_inr >= 0),
  tax_inr INTEGER NOT NULL DEFAULT 0 CHECK (tax_inr >= 0),
  total_amount_inr INTEGER NOT NULL CHECK (total_amount_inr >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'authorized', 'captured', 'failed', 'refunded')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments (tenant_id, booking_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments (provider_order_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status_created ON bookings (tenant_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_logs (tenant_id, target_type, target_id, timestamp);

CREATE TABLE IF NOT EXISTS owner_payouts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id),
  amount_inr INTEGER NOT NULL CHECK (amount_inr >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed')),
  reference_note TEXT,
  created_at TEXT NOT NULL,
  settled_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_owner_payouts_owner ON owner_payouts (tenant_id, owner_id, status);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  parking_id TEXT NOT NULL REFERENCES parking_spaces(id),
  booking_id TEXT NOT NULL REFERENCES bookings(id),
  visitor_id TEXT NOT NULL REFERENCES users(id),
  visitor_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, booking_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_parking ON reviews (tenant_id, parking_id, created_at);

CREATE TABLE IF NOT EXISTS support_messages (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  reference_code TEXT NOT NULL UNIQUE,
  user_id TEXT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  topic TEXT NOT NULL CHECK (topic IN ('booking', 'partner', 'complaint', 'other')),
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  resolution_note TEXT,
  resolved_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_support_messages_status ON support_messages (tenant_id, status, created_at);

CREATE TABLE IF NOT EXISTS visitors (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  default_vehicle_number TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'mr', 'hi')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'deleted')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, user_id),
  UNIQUE (tenant_id, email)
);

CREATE INDEX IF NOT EXISTS idx_visitors_status ON visitors (tenant_id, status);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('shahi_snan', 'parvani', 'procession', 'advisory')),
  event_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  location_area TEXT NOT NULL,
  description TEXT NOT NULL,
  expected_crowd_level TEXT NOT NULL CHECK (expected_crowd_level IN ('moderate', 'high', 'extreme')),
  parking_advisory TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'active', 'completed', 'cancelled')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tenant_id, title, event_date)
);

CREATE INDEX IF NOT EXISTS idx_events_status_date ON events (tenant_id, status, event_date);
CREATE INDEX IF NOT EXISTS idx_events_area ON events (tenant_id, location_area);

CREATE TABLE IF NOT EXISTS feedback (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  author_name TEXT NOT NULL,
  author_email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('visitor', 'owner', 'admin')),
  category TEXT NOT NULL CHECK (category IN ('general', 'parking_experience', 'app_ux', 'safety', 'bug_report')),
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  booking_ref TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'resolved')),
  admin_note TEXT,
  reviewed_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_feedback_user ON feedback (tenant_id, user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback (tenant_id, status, created_at);
