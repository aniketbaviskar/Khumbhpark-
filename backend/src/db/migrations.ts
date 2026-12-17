import type { Db } from 'mongodb';
import { DbExecutor } from '../config/database.ts';

const PHASE3_VERSION = '20261210_001_phase3_auth_profiles';
const PHASE4_VERSION = '20261211_002_phase4_partner_dashboard';
const PHASE5_VERSION = '20261211_003_phase5_booking_engine';
const PHASE5_4A_VERSION = '20261211_004_phase5_4a_media_assets';
const PHASE5_4A_2_VERSION = '20261211_005_phase5_4a_2_media_expiry_and_lifecycle';
const PHASE6_VERSION = '20261216_006_phase6_payments_reviews_support';
const PHASE7_VERSION = '20261217_007_visitors_events_feedback_mongo';

export const MIGRATION_RECORDS: ReadonlyArray<{ version: string; name: string }> = [
  {
    version: PHASE3_VERSION,
    name: 'Phase 3 auth session_version, owner_profiles, parking_documents, payments',
  },
  {
    version: PHASE4_VERSION,
    name: 'Phase 4 partner dashboard extended spaces, QR check-in/out, payouts',
  },
  {
    version: PHASE5_VERSION,
    name: 'Phase 5 pricing snapshot, vehicle category, hold expiry, extensions',
  },
  {
    version: PHASE5_4A_VERSION,
    name: 'Phase 5.4A media_assets upload authorization & orphan tracking',
  },
  {
    version: PHASE5_4A_2_VERSION,
    name: 'Phase 5.4A.2 separate attachment_expires_at & orphaned_at lifecycle columns',
  },
  {
    version: PHASE6_VERSION,
    name: 'Phase 6 reviews, support_messages, and payment/settings integration',
  },
  {
    version: PHASE7_VERSION,
    name: 'Phase 7 visitors, events, feedback collections, indexes, and updatedAt timestamps',
  },
];

export async function runMongoMigrations(db: Db): Promise<void> {
  const now = new Date().toISOString();
  const col = db.collection('schema_migrations');
  for (const mig of MIGRATION_RECORDS) {
    await col.updateOne(
      { version: mig.version },
      { $setOnInsert: { version: mig.version, name: mig.name, appliedAt: now } },
      { upsert: true }
    );
  }
}

async function addSqliteColumnsIfMissing(
  db: DbExecutor,
  table: string,
  columns: Array<{ name: string; ddl: string }>
): Promise<void> {
  const existing = await db.query<{ name: string }>(`PRAGMA table_info(${table})`);
  const names = new Set(existing.map((c) => c.name));
  for (const col of columns) {
    if (!names.has(col.name)) {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${col.ddl}`);
    }
  }
}

async function addMysqlColumnsIfMissing(
  db: DbExecutor,
  dbName: string,
  table: string,
  columns: Array<{ name: string; ddl: string }>
): Promise<void> {
  const existing = await db.query<{ COLUMN_NAME: string }>(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?`,
    [dbName, table]
  );
  const names = new Set(existing.map((c) => c.COLUMN_NAME));
  for (const col of columns) {
    if (!names.has(col.name)) {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${col.ddl}`);
    }
  }
}

export async function runSqlMigrations(db: DbExecutor, dbName?: string): Promise<void> {
  if (db.client === 'sqlite') {
    await addSqliteColumnsIfMissing(db, 'users', [
      { name: 'preferred_language', ddl: "preferred_language TEXT NOT NULL DEFAULT 'en'" },
      { name: 'session_version', ddl: 'session_version INTEGER NOT NULL DEFAULT 1' },
      { name: 'last_login_at', ddl: 'last_login_at TEXT' },
    ]);

    await addSqliteColumnsIfMissing(db, 'owner_profiles', [
      { name: 'bank_account_last4', ddl: 'bank_account_last4 TEXT' },
    ]);

    await addSqliteColumnsIfMissing(db, 'parking_spaces', [
      { name: 'workflow_stage', ddl: "workflow_stage TEXT NOT NULL DEFAULT 'pending_verification'" },
      { name: 'verification_tier', ddl: "verification_tier TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'owner_name', ddl: 'owner_name TEXT' },
      { name: 'contact_phone', ddl: 'contact_phone TEXT' },
      { name: 'state', ddl: "state TEXT DEFAULT 'Maharashtra'" },
      { name: 'district', ddl: "district TEXT DEFAULT 'Nashik'" },
      { name: 'city', ddl: "city TEXT DEFAULT 'Nashik'" },
      { name: 'full_address', ddl: 'full_address TEXT' },
      { name: 'pin_code', ddl: 'pin_code TEXT' },
      { name: 'property_type', ddl: "property_type TEXT DEFAULT 'residential'" },
      { name: 'car_capacity', ddl: 'car_capacity INTEGER DEFAULT 0' },
      { name: 'bike_capacity', ddl: 'bike_capacity INTEGER DEFAULT 0' },
      { name: 'suv_capacity', ddl: 'suv_capacity INTEGER DEFAULT 0' },
      { name: 'other_categories_json', ddl: 'other_categories_json TEXT' },
      { name: 'min_hours', ddl: 'min_hours INTEGER DEFAULT 1' },
      { name: 'max_hours', ddl: 'max_hours INTEGER DEFAULT 24' },
      { name: 'pricing_json', ddl: 'pricing_json TEXT' },
      { name: 'facilities_json', ddl: 'facilities_json TEXT' },
      { name: 'availability_json', ddl: 'availability_json TEXT' },
    ]);

    await addSqliteColumnsIfMissing(db, 'bookings', [
      { name: 'qr_token', ddl: 'qr_token TEXT' },
      { name: 'checked_in_at', ddl: 'checked_in_at TEXT' },
      { name: 'checked_out_at', ddl: 'checked_out_at TEXT' },
      { name: 'payment_status', ddl: "payment_status TEXT NOT NULL DEFAULT 'pending'" },
      { name: 'commission_inr', ddl: 'commission_inr INTEGER NOT NULL DEFAULT 0' },
      { name: 'net_owner_inr', ddl: 'net_owner_inr INTEGER NOT NULL DEFAULT 0' },
      { name: 'vehicle_category', ddl: "vehicle_category TEXT DEFAULT 'car'" },
      { name: 'billable_hours', ddl: 'billable_hours INTEGER DEFAULT 1' },
      { name: 'hold_expires_at', ddl: 'hold_expires_at TEXT' },
      { name: 'pricing_snapshot_json', ddl: 'pricing_snapshot_json TEXT' },
      { name: 'extended_count', ddl: 'extended_count INTEGER NOT NULL DEFAULT 0' },
    ]);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS media_assets (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        listing_id TEXT,
        public_id TEXT NOT NULL,
        folder TEXT NOT NULL,
        expected_format TEXT NOT NULL,
        max_size_bytes INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'authorized',
        expires_at TEXT NOT NULL,
        attachment_expires_at TEXT,
        attached_at TEXT,
        orphaned_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(tenant_id, public_id)
      );
    `);
    await addSqliteColumnsIfMissing(db, 'media_assets', [
      { name: 'attachment_expires_at', ddl: 'attachment_expires_at TEXT' },
      { name: 'orphaned_at', ddl: 'orphaned_at TEXT' },
    ]);
    await db.execute(
      `CREATE INDEX IF NOT EXISTS idx_media_assets_cleanup ON media_assets (tenant_id, status, created_at);`
    );

    await db.execute(`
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
    `);
    await db.execute(
      `CREATE INDEX IF NOT EXISTS idx_reviews_parking ON reviews (tenant_id, parking_id, created_at);`
    );

    await db.execute(`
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
    `);
    await db.execute(
      `CREATE INDEX IF NOT EXISTS idx_support_messages_status ON support_messages (tenant_id, status, created_at);`
    );

    await db.execute(`
      CREATE TABLE IF NOT EXISTS visitors (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id),
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        default_vehicle_number TEXT,
        preferred_language TEXT NOT NULL DEFAULT 'en',
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (tenant_id, user_id),
        UNIQUE (tenant_id, email)
      );
    `);
    await db.execute(
      `CREATE INDEX IF NOT EXISTS idx_visitors_status ON visitors (tenant_id, status);`
    );

    await db.execute(`
      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        event_date TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        location_area TEXT NOT NULL,
        description TEXT NOT NULL,
        expected_crowd_level TEXT NOT NULL,
        parking_advisory TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'scheduled',
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (tenant_id, title, event_date)
      );
    `);
    await db.execute(
      `CREATE INDEX IF NOT EXISTS idx_events_status_date ON events (tenant_id, status, event_date);`
    );
    await db.execute(
      `CREATE INDEX IF NOT EXISTS idx_events_area ON events (tenant_id, location_area);`
    );

    await db.execute(`
      CREATE TABLE IF NOT EXISTS feedback (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id),
        author_name TEXT NOT NULL,
        author_email TEXT NOT NULL,
        role TEXT NOT NULL,
        category TEXT NOT NULL,
        rating INTEGER NOT NULL,
        subject TEXT NOT NULL,
        message TEXT NOT NULL,
        booking_ref TEXT,
        status TEXT NOT NULL DEFAULT 'new',
        admin_note TEXT,
        reviewed_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    await db.execute(
      `CREATE INDEX IF NOT EXISTS idx_feedback_user ON feedback (tenant_id, user_id, created_at);`
    );
    await db.execute(
      `CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback (tenant_id, status, created_at);`
    );

    const now = new Date().toISOString();
    await db.execute(
      `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE7_VERSION, 'Phase 7 visitors, events, feedback collections, indexes, and updatedAt timestamps', now]
    );
    await db.execute(
      `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE3_VERSION, 'Phase 3 auth session_version, owner_profiles, parking_documents, payments', now]
    );
    await db.execute(
      `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE4_VERSION, 'Phase 4 partner dashboard extended spaces, QR check-in/out, payouts', now]
    );
    await db.execute(
      `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE5_VERSION, 'Phase 5 pricing snapshot, vehicle category, hold expiry, extensions', now]
    );
    await db.execute(
      `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE5_4A_VERSION, 'Phase 5.4A media_assets upload authorization & orphan tracking', now]
    );
    await db.execute(
      `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE5_4A_2_VERSION, 'Phase 5.4A.2 separate attachment_expires_at & orphaned_at lifecycle columns', now]
    );
    await db.execute(
      `INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE6_VERSION, 'Phase 6 reviews, support_messages, and payment/settings integration', now]
    );
    return;
  }

  if (db.client === 'mysql' && dbName) {
    await addMysqlColumnsIfMissing(db, dbName, 'users', [
      { name: 'preferred_language', ddl: "preferred_language ENUM('en', 'mr', 'hi') NOT NULL DEFAULT 'en'" },
      { name: 'session_version', ddl: 'session_version INT NOT NULL DEFAULT 1' },
      { name: 'last_login_at', ddl: 'last_login_at VARCHAR(40) NULL' },
    ]);

    await addMysqlColumnsIfMissing(db, dbName, 'owner_profiles', [
      { name: 'bank_account_last4', ddl: 'bank_account_last4 VARCHAR(8) NULL' },
    ]);

    await addMysqlColumnsIfMissing(db, dbName, 'parking_spaces', [
      { name: 'workflow_stage', ddl: "workflow_stage VARCHAR(32) NOT NULL DEFAULT 'pending_verification'" },
      { name: 'verification_tier', ddl: "verification_tier VARCHAR(32) NOT NULL DEFAULT 'pending'" },
      { name: 'owner_name', ddl: 'owner_name VARCHAR(120) NULL' },
      { name: 'contact_phone', ddl: 'contact_phone VARCHAR(20) NULL' },
      { name: 'state', ddl: "state VARCHAR(80) NULL DEFAULT 'Maharashtra'" },
      { name: 'district', ddl: "district VARCHAR(80) NULL DEFAULT 'Nashik'" },
      { name: 'city', ddl: "city VARCHAR(80) NULL DEFAULT 'Nashik'" },
      { name: 'full_address', ddl: 'full_address TEXT NULL' },
      { name: 'pin_code', ddl: 'pin_code VARCHAR(12) NULL' },
      { name: 'property_type', ddl: "property_type VARCHAR(32) NULL DEFAULT 'residential'" },
      { name: 'car_capacity', ddl: 'car_capacity INT NOT NULL DEFAULT 0' },
      { name: 'bike_capacity', ddl: 'bike_capacity INT NOT NULL DEFAULT 0' },
      { name: 'suv_capacity', ddl: 'suv_capacity INT NOT NULL DEFAULT 0' },
      { name: 'other_categories_json', ddl: 'other_categories_json TEXT NULL' },
      { name: 'min_hours', ddl: 'min_hours INT NOT NULL DEFAULT 1' },
      { name: 'max_hours', ddl: 'max_hours INT NOT NULL DEFAULT 24' },
      { name: 'pricing_json', ddl: 'pricing_json TEXT NULL' },
      { name: 'facilities_json', ddl: 'facilities_json TEXT NULL' },
      { name: 'availability_json', ddl: 'availability_json TEXT NULL' },
    ]);

    await addMysqlColumnsIfMissing(db, dbName, 'bookings', [
      { name: 'qr_token', ddl: 'qr_token VARCHAR(128) NULL' },
      { name: 'checked_in_at', ddl: 'checked_in_at VARCHAR(40) NULL' },
      { name: 'checked_out_at', ddl: 'checked_out_at VARCHAR(40) NULL' },
      { name: 'payment_status', ddl: "payment_status VARCHAR(24) NOT NULL DEFAULT 'pending'" },
      { name: 'commission_inr', ddl: 'commission_inr INT NOT NULL DEFAULT 0' },
      { name: 'net_owner_inr', ddl: 'net_owner_inr INT NOT NULL DEFAULT 0' },
      { name: 'vehicle_category', ddl: "vehicle_category VARCHAR(24) NULL DEFAULT 'car'" },
      { name: 'billable_hours', ddl: 'billable_hours INT NOT NULL DEFAULT 1' },
      { name: 'hold_expires_at', ddl: 'hold_expires_at VARCHAR(40) NULL' },
      { name: 'pricing_snapshot_json', ddl: 'pricing_snapshot_json TEXT NULL' },
      { name: 'extended_count', ddl: 'extended_count INT NOT NULL DEFAULT 0' },
    ]);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS media_assets (
        id VARCHAR(64) PRIMARY KEY,
        tenant_id VARCHAR(64) NOT NULL,
        owner_id VARCHAR(64) NOT NULL,
        listing_id VARCHAR(64) NULL,
        public_id VARCHAR(255) NOT NULL,
        folder VARCHAR(255) NOT NULL,
        expected_format VARCHAR(16) NOT NULL,
        max_size_bytes INT NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'authorized',
        expires_at VARCHAR(40) NOT NULL,
        attachment_expires_at VARCHAR(40) NULL,
        attached_at VARCHAR(40) NULL,
        orphaned_at VARCHAR(40) NULL,
        created_at VARCHAR(40) NOT NULL,
        UNIQUE KEY uq_media_assets_tenant_public_id (tenant_id, public_id),
        INDEX idx_media_assets_cleanup (tenant_id, status, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    await addMysqlColumnsIfMissing(db, dbName, 'media_assets', [
      { name: 'attachment_expires_at', ddl: 'attachment_expires_at VARCHAR(40) NULL' },
      { name: 'orphaned_at', ddl: 'orphaned_at VARCHAR(40) NULL' },
    ]);

    await db.execute(`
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
        INDEX idx_reviews_parking (tenant_id, parking_id, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS support_messages (
        id VARCHAR(64) PRIMARY KEY,
        tenant_id VARCHAR(64) NOT NULL,
        reference_code VARCHAR(32) NOT NULL,
        user_id VARCHAR(64) NULL,
        name VARCHAR(120) NOT NULL,
        email VARCHAR(255) NOT NULL,
        topic VARCHAR(24) NOT NULL,
        message TEXT NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'open',
        resolution_note TEXT NULL,
        resolved_by VARCHAR(64) NULL,
        created_at VARCHAR(40) NOT NULL,
        updated_at VARCHAR(40) NOT NULL,
        UNIQUE KEY uq_support_reference (reference_code),
        INDEX idx_support_messages_status (tenant_id, status, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS visitors (
        id VARCHAR(64) PRIMARY KEY,
        tenant_id VARCHAR(64) NOT NULL,
        user_id VARCHAR(64) NOT NULL,
        name VARCHAR(120) NOT NULL,
        email VARCHAR(255) NOT NULL,
        phone VARCHAR(20) NOT NULL,
        default_vehicle_number VARCHAR(32) NULL,
        preferred_language VARCHAR(8) NOT NULL DEFAULT 'en',
        status VARCHAR(24) NOT NULL DEFAULT 'active',
        created_at VARCHAR(40) NOT NULL,
        updated_at VARCHAR(40) NOT NULL,
        UNIQUE KEY uq_visitors_user (tenant_id, user_id),
        UNIQUE KEY uq_visitors_email (tenant_id, email),
        INDEX idx_visitors_status (tenant_id, status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS events (
        id VARCHAR(64) PRIMARY KEY,
        tenant_id VARCHAR(64) NOT NULL,
        title VARCHAR(180) NOT NULL,
        category VARCHAR(32) NOT NULL,
        event_date VARCHAR(16) NOT NULL,
        start_time VARCHAR(8) NOT NULL,
        end_time VARCHAR(8) NOT NULL,
        location_area VARCHAR(100) NOT NULL,
        description TEXT NOT NULL,
        expected_crowd_level VARCHAR(24) NOT NULL,
        parking_advisory TEXT NOT NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'scheduled',
        created_by VARCHAR(64) NOT NULL,
        created_at VARCHAR(40) NOT NULL,
        updated_at VARCHAR(40) NOT NULL,
        UNIQUE KEY uq_events_title_date (tenant_id, title, event_date),
        INDEX idx_events_status_date (tenant_id, status, event_date),
        INDEX idx_events_area (tenant_id, location_area)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS feedback (
        id VARCHAR(64) PRIMARY KEY,
        tenant_id VARCHAR(64) NOT NULL,
        user_id VARCHAR(64) NOT NULL,
        author_name VARCHAR(120) NOT NULL,
        author_email VARCHAR(255) NOT NULL,
        role VARCHAR(24) NOT NULL,
        category VARCHAR(32) NOT NULL,
        rating TINYINT NOT NULL,
        subject VARCHAR(160) NOT NULL,
        message TEXT NOT NULL,
        booking_ref VARCHAR(40) NULL,
        status VARCHAR(24) NOT NULL DEFAULT 'new',
        admin_note TEXT NULL,
        reviewed_by VARCHAR(64) NULL,
        created_at VARCHAR(40) NOT NULL,
        updated_at VARCHAR(40) NOT NULL,
        INDEX idx_feedback_user (tenant_id, user_id, created_at),
        INDEX idx_feedback_status (tenant_id, status, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    const now = new Date().toISOString();
    await db.execute(
      `INSERT IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE3_VERSION, 'Phase 3 auth session_version, owner_profiles, parking_documents, payments', now]
    );
    await db.execute(
      `INSERT IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE4_VERSION, 'Phase 4 partner dashboard extended spaces, QR check-in/out, payouts', now]
    );
    await db.execute(
      `INSERT IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE5_VERSION, 'Phase 5 pricing snapshot, vehicle category, hold expiry, extensions', now]
    );
    await db.execute(
      `INSERT IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE5_4A_VERSION, 'Phase 5.4A media_assets upload authorization & orphan tracking', now]
    );
    await db.execute(
      `INSERT IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE5_4A_2_VERSION, 'Phase 5.4A.2 separate attachment_expires_at & orphaned_at lifecycle columns', now]
    );
    await db.execute(
      `INSERT IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE6_VERSION, 'Phase 6 reviews, support_messages, and payment/settings integration', now]
    );
    await db.execute(
      `INSERT IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [PHASE7_VERSION, 'Phase 7 visitors, events, feedback collections, indexes, and updatedAt timestamps', now]
    );
  }
}
