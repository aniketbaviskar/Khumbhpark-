import { DatabaseClient } from '../config/database.ts';
import { hashPassword } from '../utils/crypto.ts';

export async function seedDatabaseIfEmpty(db: DatabaseClient, tenantId: string): Promise<void> {
  const existingArea = await db.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM areas WHERE tenant_id = ?',
    [tenantId]
  );

  if ((existingArea?.cnt ?? 0) === 0) {
    const areas = [
      ['area-1', 'Panchavati', 'North bank near Ramkund & Kalaram'],
      ['area-2', 'Ramkund', 'Main Godavari bathing ghat precinct'],
      ['area-3', 'Tapovan', 'Sadhugram & Kapila-Godavari sangam'],
      ['area-4', 'Gangapur Road', 'West residential corridor'],
      ['area-5', 'College Road', 'Central educational & market district'],
      ['area-6', 'Dwarka', 'NH-60 junction & bus approach'],
      ['area-7', 'Nashik Road', 'Railway station approach & east suburbs'],
      ['area-8', 'Trimbak Road', 'Trimbakeshwar route & Mahamarg'],
      ['area-9', 'Satpur', 'West ring road park-and-walk zone'],
      ['area-10', 'Cidco', 'South-west residential sector'],
      ['area-11', 'Adgaon', 'Mumbai-Agra highway north entry'],
      ['area-12', 'Makhmalabad', 'Northern agricultural ring approach'],
    ] as const;

    for (const [id, name, zoneNote] of areas) {
      await db.execute(
        'INSERT INTO areas (id, tenant_id, name, zone_note, active) VALUES (?, ?, ?, ?, 1)',
        [id, tenantId, name, zoneNote]
      );
    }
  }

  const existingUser = await db.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM users WHERE tenant_id = ?',
    [tenantId]
  );

  if ((existingUser?.cnt ?? 0) > 0) {
    return;
  }

  const visitorHash = hashPassword('Kumbh2027!');
  const adminHash = hashPassword('Admin2027!');

  const users = [
    [
      'user-visitor-1',
      'Ramesh Kulkarni',
      'ramesh.k@example.in',
      '9822044110',
      visitorHash,
      'visitor',
      'active',
      'MH 12 RT 4821',
      '2026-11-18T09:15:00+05:30',
    ],
    [
      'user-visitor-2',
      'Anjali Joshi',
      'anjali.j@example.in',
      '9765088219',
      visitorHash,
      'visitor',
      'active',
      'MH 14 DX 9032',
      '2026-11-22T14:20:00+05:30',
    ],
    [
      'user-owner-1',
      'Sunita Deshmukh',
      'sunita.d@example.in',
      '9823012345',
      visitorHash,
      'owner',
      'active',
      null,
      '2026-11-10T11:00:00+05:30',
    ],
    [
      'user-owner-2',
      'Prakash More',
      'prakash.m@example.in',
      '9422155780',
      visitorHash,
      'owner',
      'active',
      null,
      '2026-11-12T16:40:00+05:30',
    ],
    [
      'user-owner-3',
      'Kavita Patwardhan',
      'kavita.p@example.in',
      '9890123456',
      visitorHash,
      'owner',
      'active',
      null,
      '2026-11-15T08:30:00+05:30',
    ],
    [
      'user-admin-1',
      'Imran Shaikh',
      'imran.admin@kumbhpark.in',
      '9823002027',
      adminHash,
      'admin',
      'active',
      null,
      '2026-11-01T08:00:00+05:30',
    ],
  ] as const;

  for (const u of users) {
    await db.execute(
      `INSERT INTO users (id, tenant_id, name, email, phone, password_hash, role, status, default_vehicle_number, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [u[0], tenantId, u[1], u[2], u[3], u[4], u[5], u[6], u[7], u[8]]
    );
  }

  const listings = [
    [
      'space-1',
      'user-owner-1',
      'Panchavati Courtyard',
      'Panchavati',
      '600m walk to Ramkund Ghat',
      'Gated residential courtyard with natural tree shade and CCTV at the main entrance. Suitable for sedans, hatchbacks, or two-wheelers. Exact street lane and arrival instructions are shared only after booking confirmation.',
      'both',
      40,
      3,
      'approved',
      1,
      0,
      null,
      20.0085,
      73.7918,
      '2026-11-14T10:15:00+05:30',
      '2026-11-14T14:20:00+05:30',
    ],
    [
      'space-2',
      'user-owner-2',
      'Tapovan Garden Driveway',
      'Tapovan',
      '450m to Kapila Sangam shuttle point',
      'Quiet tree-lined residential driveway with wide turning clearance and easy exit toward the outer ring road. Concrete paving, well-lit at dusk.',
      'car',
      30,
      2,
      'approved',
      1,
      0,
      null,
      19.9972,
      73.8114,
      '2026-11-15T12:10:00+05:30',
      '2026-11-15T15:00:00+05:30',
    ],
    [
      'space-3',
      'user-owner-3',
      'Gangapur Road Home Plot',
      'Gangapur Road',
      'Near Someshwar link road',
      'Lockable front compound ideal for scooters and motorcycles. Concrete floor with overhead tin shed protecting from sun and rain.',
      'bike',
      25,
      6,
      'approved',
      1,
      0,
      null,
      20.0112,
      73.7589,
      '2026-11-16T09:00:00+05:30',
      '2026-11-16T11:30:00+05:30',
    ],
    [
      'space-4',
      'user-owner-2',
      'Kalaram Lane Compound',
      'Panchavati',
      '400m to Kalaram Mandir East Gate',
      'Paved private residential plot suitable for sedans and SUVs. Host family is on site between 5:30 AM and 10:30 PM.',
      'car',
      50,
      4,
      'approved',
      1,
      0,
      null,
      20.0067,
      73.7962,
      '2026-11-19T10:30:00+05:30',
      '2026-11-19T13:15:00+05:30',
    ],
    [
      'space-5',
      'user-owner-3',
      'Sita Gufaa Veranda',
      'Ramkund',
      '350m to Godavari Ghat steps',
      'Covered front veranda with lockable iron gate strictly for two-wheelers. Helmet storage shelf available with host.',
      'bike',
      20,
      8,
      'approved',
      1,
      0,
      null,
      20.0074,
      73.7931,
      '2026-11-20T08:45:00+05:30',
      '2026-11-20T10:00:00+05:30',
    ],
    [
      'space-6',
      'user-owner-3',
      'College Road Corner Bays',
      'College Road',
      'Near BYK Signal walking corridor',
      'Clean commercial building forecourt open outside office hours and throughout Mela peak days. Wide entry ramp for SUVs.',
      'both',
      45,
      5,
      'approved',
      1,
      0,
      null,
      20.0052,
      73.7634,
      '2026-11-25T16:20:00+05:30',
      '2026-11-26T09:10:00+05:30',
    ],
    [
      'space-7',
      'user-owner-1',
      'Nashik Road Side Yard',
      'Nashik Road',
      '10 min walk to Nashik Road Railway Station',
      'Open paved side yard convenient for pilgrims arriving via Samruddhi corridor and taking city shuttles to Ramkund.',
      'car',
      30,
      2,
      'pending',
      1,
      0,
      null,
      null,
      null,
      '2026-12-02T14:15:00+05:30',
      '2026-12-02T14:15:00+05:30',
    ],
    [
      'space-8',
      'user-owner-2',
      'Dwarka Circle Shop Front',
      'Dwarka',
      '300m east of Dwarka Bus Stop',
      'Wide commercial compound available during Mela hours. Watchman present during daytime hours.',
      'both',
      50,
      4,
      'pending',
      1,
      0,
      null,
      null,
      null,
      '2026-12-02T17:40:00+05:30',
      '2026-12-02T17:40:00+05:30',
    ],
    [
      'space-9',
      'user-owner-1',
      'Old Agra Rd Gate',
      'Dwarka',
      'Near Old Agra Highway bridge',
      'Private bungalow side slot behind iron gate.',
      'car',
      60,
      1,
      'rejected',
      1,
      0,
      'Description originally included exact house number and gate PIN. Remove private access details and resubmit.',
      null,
      null,
      '2026-11-28T09:00:00+05:30',
      '2026-11-28T11:20:00+05:30',
    ],
  ] as const;

  for (const s of listings) {
    await db.execute(
      `INSERT INTO parking_spaces (
        id, tenant_id, owner_id, title, area, landmark_note, description,
        vehicle_type, price_per_hour, capacity, status, available,
        suspended_by_admin, rejection_reason, approx_lat, approx_lng, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        s[0],
        tenantId,
        s[1],
        s[2],
        s[3],
        s[4],
        s[5],
        s[6],
        s[7],
        s[8],
        s[9],
        s[10],
        s[11],
        s[12],
        s[13],
        s[14],
        s[15],
        s[16],
      ]
    );
  }

  const bookings = [
    [
      'book-1',
      'KP-2027-0814',
      'space-1',
      'user-visitor-1',
      '2027-08-14',
      '07:00',
      '13:00',
      'MH 12 RT 4821',
      'accepted',
      240,
      null,
      'seed-book-1',
      '2026-12-01T11:20:00+05:30',
      '2026-12-01T12:15:00+05:30',
    ],
    [
      'book-2',
      'KP-2027-0815',
      'space-2',
      'user-visitor-1',
      '2027-08-15',
      '08:00',
      '12:00',
      'MH 12 RT 4821',
      'pending',
      120,
      null,
      'seed-book-2',
      '2026-12-02T19:00:00+05:30',
      null,
    ],
    [
      'book-3',
      'KP-2027-0812',
      'space-4',
      'user-visitor-1',
      '2027-08-12',
      '06:00',
      '10:00',
      'MH 12 RT 4821',
      'rejected',
      200,
      'Family vehicle arriving during early morning Shahi Snan hours.',
      'seed-book-3',
      '2026-11-30T15:10:00+05:30',
      '2026-11-30T17:45:00+05:30',
    ],
    [
      'book-4',
      'KP-2027-0816',
      'space-1',
      'user-visitor-2',
      '2027-08-15',
      '09:00',
      '15:00',
      'MH 14 DX 9032',
      'pending',
      240,
      null,
      'seed-book-4',
      '2026-12-02T20:10:00+05:30',
      null,
    ],
  ] as const;

  for (const b of bookings) {
    await db.execute(
      `INSERT INTO bookings (
        id, tenant_id, reference_code, parking_id, visitor_id, booking_date,
        start_time, end_time, vehicle_number, status, estimated_amount_inr,
        decision_reason, flagged_for_admin_review, idempotency_key, created_at, decided_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [b[0], tenantId, b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9], b[10], b[11], b[12], b[13]]
    );
  }

  const audits = [
    [
      'audit-1',
      'user-admin-1',
      'Imran Shaikh',
      'admin',
      'listing.approved',
      'listing',
      'space-1',
      'Panchavati Courtyard',
      'pending',
      'approved',
      'Verified Nashik area details, rate, and privacy compliance.',
      '2026-11-14T14:20:00+05:30',
    ],
    [
      'audit-2',
      'user-admin-1',
      'Imran Shaikh',
      'admin',
      'listing.rejected',
      'listing',
      'space-9',
      'Old Agra Rd Gate',
      'pending',
      'rejected',
      'Contains exact house number & gate PIN in public description.',
      '2026-11-28T11:20:00+05:30',
    ],
    [
      'audit-3',
      'user-owner-1',
      'Sunita Deshmukh',
      'owner',
      'booking.accepted',
      'booking',
      'book-1',
      'KP-2027-0814 (Panchavati Courtyard)',
      'pending',
      'accepted',
      'Owner accepted booking request.',
      '2026-12-01T12:15:00+05:30',
    ],
  ] as const;

  for (const a of audits) {
    await db.execute(
      `INSERT INTO audit_logs (
        id, tenant_id, actor_id, actor_name, actor_role, action,
        target_type, target_id, target_label, old_value, new_value, reason, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [a[0], tenantId, a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[8], a[9], a[10], a[11]]
    );
  }

  await db.execute(
    `INSERT INTO abuse_reports (
      id, tenant_id, target_type, target_id, target_label,
      reporter_ids_json, reasons_json, report_count, status, created_at, updated_at
    ) VALUES (?, ?, 'listing', 'space-6', 'College Road Corner Bays', ?, ?, 1, 'open', ?, ?)`,
    [
      'report-1',
      tenantId,
      JSON.stringify(['user-visitor-2']),
      JSON.stringify(['Confirm whether evening gate stays open after 9 PM during peak days.']),
      '2026-12-02T11:30:00+05:30',
      '2026-12-02T11:30:00+05:30',
    ]
  );

  const notifications = [
    [
      'notif-1',
      'user-visitor-1',
      'Booking accepted · KP-2027-0814',
      'Sunita Deshmukh accepted your Panchavati Courtyard slot for 14/08/2027 (07:00 AM – 01:00 PM).',
      'success',
      '2026-12-01T12:15:00+05:30',
    ],
    [
      'notif-2',
      'user-owner-1',
      'New booking request received',
      'Anjali Joshi requested Panchavati Courtyard for 15/08/2027 (09:00 AM – 03:00 PM).',
      'info',
      '2026-12-02T20:10:00+05:30',
    ],
    [
      'notif-3',
      'user-owner-1',
      'Listing moderation update',
      'Old Agra Rd Gate requires edits before approval. See rejection note below.',
      'warning',
      '2026-11-28T11:20:00+05:30',
    ],
  ] as const;

  for (const n of notifications) {
    await db.execute(
      `INSERT INTO notifications (id, tenant_id, user_id, title, message, variant, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      [n[0], tenantId, n[1], n[2], n[3], n[4], n[5]]
    );
  }
}
