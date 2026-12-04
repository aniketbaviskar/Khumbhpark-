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
