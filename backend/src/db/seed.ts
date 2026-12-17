import { DatabaseClient } from '../config/database.ts';
import { logger } from '../config/logger.ts';
import {
  AbuseReport,
  AuditLogEntry,
  Booking,
  InAppNotification,
  KumbhEvent,
  ManagedArea,
  ParkingSpace,
  User,
  VisitorRecord,
} from '../models/types.ts';
import { hashPassword } from '../utils/crypto.ts';

const AREAS: Array<{ id: string; name: string; zoneNote: string }> = [
  { id: 'area-1', name: 'Panchavati', zoneNote: 'North bank near Ramkund & Kalaram' },
  { id: 'area-2', name: 'Ramkund', zoneNote: 'Main Godavari bathing ghat precinct' },
  { id: 'area-3', name: 'Tapovan', zoneNote: 'Sadhugram & Kapila-Godavari sangam' },
  { id: 'area-4', name: 'Gangapur Road', zoneNote: 'West residential corridor' },
  { id: 'area-5', name: 'College Road', zoneNote: 'Central educational & market district' },
  { id: 'area-6', name: 'Dwarka', zoneNote: 'NH-60 junction & bus approach' },
  { id: 'area-7', name: 'Nashik Road', zoneNote: 'Railway station approach & east suburbs' },
  { id: 'area-8', name: 'Trimbak Road', zoneNote: 'Trimbakeshwar route & Mahamarg' },
  { id: 'area-9', name: 'Satpur', zoneNote: 'West ring road park-and-walk zone' },
  { id: 'area-10', name: 'Cidco', zoneNote: 'South-west residential sector' },
  { id: 'area-11', name: 'Adgaon', zoneNote: 'Mumbai-Agra highway north entry' },
  { id: 'area-12', name: 'Makhmalabad', zoneNote: 'Northern agricultural ring approach' },
];

function buildUsers(tenantId: string, visitorHash: string, adminHash: string): User[] {
  return [
    {
      id: 'user-visitor-1',
      tenantId,
      name: 'Ramesh Kulkarni',
      email: 'ramesh.k@example.in',
      phone: '9822044110',
      passwordHash: visitorHash,
      role: 'visitor',
      status: 'active',
      defaultVehicleNumber: 'MH 12 RT 4821',
      createdAt: '2026-11-18T09:15:00+05:30',
    },
    {
      id: 'user-visitor-2',
      tenantId,
      name: 'Anjali Joshi',
      email: 'anjali.j@example.in',
      phone: '9765088219',
      passwordHash: visitorHash,
      role: 'visitor',
      status: 'active',
      defaultVehicleNumber: 'MH 14 DX 9032',
      createdAt: '2026-11-22T14:20:00+05:30',
    },
    {
      id: 'user-owner-1',
      tenantId,
      name: 'Sunita Deshmukh',
      email: 'sunita.d@example.in',
      phone: '9823012345',
      passwordHash: visitorHash,
      role: 'owner',
      status: 'active',
      createdAt: '2026-11-10T11:00:00+05:30',
    },
    {
      id: 'user-owner-2',
      tenantId,
      name: 'Prakash More',
      email: 'prakash.m@example.in',
      phone: '9422155780',
      passwordHash: visitorHash,
      role: 'owner',
      status: 'active',
      createdAt: '2026-11-12T16:40:00+05:30',
    },
    {
      id: 'user-owner-3',
      tenantId,
      name: 'Kavita Patwardhan',
      email: 'kavita.p@example.in',
      phone: '9890123456',
      passwordHash: visitorHash,
      role: 'owner',
      status: 'active',
      createdAt: '2026-11-15T08:30:00+05:30',
    },
    {
      id: 'user-admin-1',
      tenantId,
      name: 'Imran Shaikh',
      email: 'imran.admin@kumbhpark.in',
      phone: '9823002027',
      passwordHash: adminHash,
      role: 'admin',
      status: 'active',
      createdAt: '2026-11-01T08:00:00+05:30',
    },
  ];
}

function buildListings(tenantId: string): ParkingSpace[] {
  return [
    {
      id: 'space-1',
      tenantId,
      ownerId: 'user-owner-1',
      title: 'Panchavati Courtyard',
      area: 'Panchavati',
      landmarkNote: '600m walk to Ramkund Ghat',
      description:
        'Gated residential courtyard with natural tree shade and CCTV at the main entrance. Suitable for sedans, hatchbacks, or two-wheelers. Exact street lane and arrival instructions are shared only after booking confirmation.',
      vehicleType: 'both',
      pricePerHour: 40,
      capacity: 3,
      status: 'approved',
      available: true,
      suspendedByAdmin: false,
      approxCoords: { lat: 20.0085, lng: 73.7918 },
      createdAt: '2026-11-14T10:15:00+05:30',
      updatedAt: '2026-11-14T14:20:00+05:30',
    },
    {
      id: 'space-2',
      tenantId,
      ownerId: 'user-owner-2',
      title: 'Tapovan Garden Driveway',
      area: 'Tapovan',
      landmarkNote: '450m to Kapila Sangam shuttle point',
      description:
        'Quiet tree-lined residential driveway with wide turning clearance and easy exit toward the outer ring road. Concrete paving, well-lit at dusk.',
      vehicleType: 'car',
      pricePerHour: 30,
      capacity: 2,
      status: 'approved',
      available: true,
      suspendedByAdmin: false,
      approxCoords: { lat: 19.9972, lng: 73.8114 },
      createdAt: '2026-11-15T12:10:00+05:30',
      updatedAt: '2026-11-15T15:00:00+05:30',
    },
    {
      id: 'space-3',
      tenantId,
      ownerId: 'user-owner-3',
      title: 'Gangapur Road Home Plot',
      area: 'Gangapur Road',
      landmarkNote: 'Near Someshwar link road',
      description:
        'Lockable front compound ideal for scooters and motorcycles. Concrete floor with overhead tin shed protecting from sun and rain.',
      vehicleType: 'bike',
      pricePerHour: 25,
      capacity: 6,
      status: 'approved',
      available: true,
      suspendedByAdmin: false,
      approxCoords: { lat: 20.0112, lng: 73.7589 },
      createdAt: '2026-11-16T09:00:00+05:30',
      updatedAt: '2026-11-16T11:30:00+05:30',
    },
    {
      id: 'space-4',
      tenantId,
      ownerId: 'user-owner-2',
      title: 'Kalaram Lane Compound',
      area: 'Panchavati',
      landmarkNote: '400m to Kalaram Mandir East Gate',
      description:
        'Paved private residential plot suitable for sedans and SUVs. Host family is on site between 5:30 AM and 10:30 PM.',
      vehicleType: 'car',
      pricePerHour: 50,
      capacity: 4,
      status: 'approved',
      available: true,
      suspendedByAdmin: false,
      approxCoords: { lat: 20.0067, lng: 73.7962 },
      createdAt: '2026-11-19T10:30:00+05:30',
      updatedAt: '2026-11-19T13:15:00+05:30',
    },
    {
      id: 'space-5',
      tenantId,
      ownerId: 'user-owner-3',
      title: 'Sita Gufaa Veranda',
      area: 'Ramkund',
      landmarkNote: '350m to Godavari Ghat steps',
      description:
        'Covered front veranda with lockable iron gate strictly for two-wheelers. Helmet storage shelf available with host.',
      vehicleType: 'bike',
      pricePerHour: 20,
      capacity: 8,
      status: 'approved',
      available: true,
      suspendedByAdmin: false,
      approxCoords: { lat: 20.0074, lng: 73.7931 },
      createdAt: '2026-11-20T08:45:00+05:30',
      updatedAt: '2026-11-20T10:00:00+05:30',
    },
    {
      id: 'space-6',
      tenantId,
      ownerId: 'user-owner-3',
      title: 'College Road Corner Bays',
      area: 'College Road',
      landmarkNote: 'Near BYK Signal walking corridor',
      description:
        'Clean commercial building forecourt open outside office hours and throughout Mela peak days. Wide entry ramp for SUVs.',
      vehicleType: 'both',
      pricePerHour: 45,
      capacity: 5,
      status: 'approved',
      available: true,
      suspendedByAdmin: false,
      approxCoords: { lat: 20.0052, lng: 73.7634 },
      createdAt: '2026-11-25T16:20:00+05:30',
      updatedAt: '2026-11-26T09:10:00+05:30',
    },
    {
      id: 'space-7',
      tenantId,
      ownerId: 'user-owner-1',
      title: 'Nashik Road Side Yard',
      area: 'Nashik Road',
      landmarkNote: '10 min walk to Nashik Road Railway Station',
      description:
        'Open paved side yard convenient for pilgrims arriving via Samruddhi corridor and taking city shuttles to Ramkund.',
      vehicleType: 'car',
      pricePerHour: 30,
      capacity: 2,
      status: 'pending',
      available: true,
      suspendedByAdmin: false,
      createdAt: '2026-12-02T14:15:00+05:30',
      updatedAt: '2026-12-02T14:15:00+05:30',
    },
    {
      id: 'space-8',
      tenantId,
      ownerId: 'user-owner-2',
      title: 'Dwarka Circle Shop Front',
      area: 'Dwarka',
      landmarkNote: '300m east of Dwarka Bus Stop',
      description:
        'Wide commercial compound available during Mela hours. Watchman present during daytime hours.',
      vehicleType: 'both',
      pricePerHour: 50,
      capacity: 4,
      status: 'pending',
      available: true,
      suspendedByAdmin: false,
      createdAt: '2026-12-02T17:40:00+05:30',
      updatedAt: '2026-12-02T17:40:00+05:30',
    },
    {
      id: 'space-9',
      tenantId,
      ownerId: 'user-owner-1',
      title: 'Old Agra Rd Gate',
      area: 'Dwarka',
      landmarkNote: 'Near Old Agra Highway bridge',
      description: 'Private bungalow side slot behind iron gate.',
      vehicleType: 'car',
      pricePerHour: 60,
      capacity: 1,
      status: 'rejected',
      available: true,
      suspendedByAdmin: false,
      rejectionReason:
        'Description originally included exact house number and gate PIN. Remove private access details and resubmit.',
      createdAt: '2026-11-28T09:00:00+05:30',
      updatedAt: '2026-11-28T11:20:00+05:30',
    },
  ];
}

function buildBookings(tenantId: string): Booking[] {
  return [
    {
      id: 'book-1',
      tenantId,
      referenceCode: 'KP-2027-0814',
      parkingId: 'space-1',
      visitorId: 'user-visitor-1',
      date: '2027-08-14',
      startTime: '07:00',
      endTime: '13:00',
      vehicleNumber: 'MH 12 RT 4821',
      status: 'accepted',
      estimatedAmountInr: 240,
      flaggedForAdminReview: false,
      idempotencyKey: 'seed-book-1',
      createdAt: '2026-12-01T11:20:00+05:30',
      decidedAt: '2026-12-01T12:15:00+05:30',
    },
    {
      id: 'book-2',
      tenantId,
      referenceCode: 'KP-2027-0815',
      parkingId: 'space-2',
      visitorId: 'user-visitor-1',
      date: '2027-08-15',
      startTime: '08:00',
      endTime: '12:00',
      vehicleNumber: 'MH 12 RT 4821',
      status: 'pending',
      estimatedAmountInr: 120,
      flaggedForAdminReview: false,
      idempotencyKey: 'seed-book-2',
      createdAt: '2026-12-02T19:00:00+05:30',
    },
    {
      id: 'book-3',
      tenantId,
      referenceCode: 'KP-2027-0812',
      parkingId: 'space-4',
      visitorId: 'user-visitor-1',
      date: '2027-08-12',
      startTime: '06:00',
      endTime: '10:00',
      vehicleNumber: 'MH 12 RT 4821',
      status: 'rejected',
      estimatedAmountInr: 200,
      decisionReason: 'Family vehicle arriving during early morning Shahi Snan hours.',
      flaggedForAdminReview: false,
      idempotencyKey: 'seed-book-3',
      createdAt: '2026-11-30T15:10:00+05:30',
      decidedAt: '2026-11-30T17:45:00+05:30',
    },
    {
      id: 'book-4',
      tenantId,
      referenceCode: 'KP-2027-0816',
      parkingId: 'space-1',
      visitorId: 'user-visitor-2',
      date: '2027-08-15',
      startTime: '09:00',
      endTime: '15:00',
      vehicleNumber: 'MH 14 DX 9032',
      status: 'pending',
      estimatedAmountInr: 240,
      flaggedForAdminReview: false,
      idempotencyKey: 'seed-book-4',
      createdAt: '2026-12-02T20:10:00+05:30',
    },
  ];
}

function buildAudits(tenantId: string): AuditLogEntry[] {
  return [
    {
      id: 'audit-1',
      tenantId,
      actorId: 'user-admin-1',
      actorName: 'Imran Shaikh',
      actorRole: 'admin',
      action: 'listing.approved',
      targetType: 'listing',
      targetId: 'space-1',
      targetLabel: 'Panchavati Courtyard',
      oldValue: 'pending',
      newValue: 'approved',
      reason: 'Verified Nashik area details, rate, and privacy compliance.',
      timestamp: '2026-11-14T14:20:00+05:30',
    },
    {
      id: 'audit-2',
      tenantId,
      actorId: 'user-admin-1',
      actorName: 'Imran Shaikh',
      actorRole: 'admin',
      action: 'listing.rejected',
      targetType: 'listing',
      targetId: 'space-9',
      targetLabel: 'Old Agra Rd Gate',
      oldValue: 'pending',
      newValue: 'rejected',
      reason: 'Contains exact house number & gate PIN in public description.',
      timestamp: '2026-11-28T11:20:00+05:30',
    },
    {
      id: 'audit-3',
      tenantId,
      actorId: 'user-owner-1',
      actorName: 'Sunita Deshmukh',
      actorRole: 'owner',
      action: 'booking.accepted',
      targetType: 'booking',
      targetId: 'book-1',
      targetLabel: 'KP-2027-0814 (Panchavati Courtyard)',
      oldValue: 'pending',
      newValue: 'accepted',
      reason: 'Owner accepted booking request.',
      timestamp: '2026-12-01T12:15:00+05:30',
    },
  ];
}

function buildReports(tenantId: string): AbuseReport[] {
  return [
    {
      id: 'report-1',
      tenantId,
      targetType: 'listing',
      targetId: 'space-6',
      targetLabel: 'College Road Corner Bays',
      reporterIds: ['user-visitor-2'],
      reasons: ['Confirm whether evening gate stays open after 9 PM during peak days.'],
      reportCount: 1,
      status: 'open',
      createdAt: '2026-12-02T11:30:00+05:30',
      updatedAt: '2026-12-02T11:30:00+05:30',
    },
  ];
}

function buildNotifications(tenantId: string): InAppNotification[] {
  return [
    {
      id: 'notif-1',
      tenantId,
      userId: 'user-visitor-1',
      title: 'Booking accepted · KP-2027-0814',
      message:
        'Sunita Deshmukh accepted your Panchavati Courtyard slot for 14/08/2027 (07:00 AM – 01:00 PM).',
      variant: 'success',
      read: false,
      createdAt: '2026-12-01T12:15:00+05:30',
    },
    {
      id: 'notif-2',
      tenantId,
      userId: 'user-owner-1',
      title: 'New booking request received',
      message:
        'Anjali Joshi requested Panchavati Courtyard for 15/08/2027 (09:00 AM – 03:00 PM).',
      variant: 'info',
      read: false,
      createdAt: '2026-12-02T20:10:00+05:30',
    },
    {
      id: 'notif-3',
      tenantId,
      userId: 'user-owner-1',
      title: 'Listing moderation update',
      message: 'Old Agra Rd Gate requires edits before approval. See rejection note below.',
      variant: 'warning',
      read: false,
      createdAt: '2026-11-28T11:20:00+05:30',
    },
  ];
}

function buildEvents(tenantId: string): KumbhEvent[] {
  return [
    {
      id: 'evt-shahi-snan-1',
      tenantId,
      title: 'Pratham Shahi Snan (First Royal Bath)',
      category: 'shahi_snan',
      date: '2027-08-02',
      startTime: '04:00',
      endTime: '18:00',
      locationArea: 'Ramkund',
      description: 'First sacred Amrit Snan procession along Ramkund and Godavari ghats.',
      expectedCrowdLevel: 'extreme',
      parkingAdvisory: 'Private vehicles restricted inside 2 km ring after 05:00 IST. Pre-book Panchavati or Dwarka buffer lots.',
      status: 'scheduled',
      createdBy: 'system',
      createdAt: '2026-12-01T00:00:00+05:30',
      updatedAt: '2026-12-01T00:00:00+05:30',
    },
    {
      id: 'evt-shahi-snan-2',
      tenantId,
      title: 'Dwitiya Shahi Snan (Second Royal Bath)',
      category: 'shahi_snan',
      date: '2027-08-14',
      startTime: '04:00',
      endTime: '19:00',
      locationArea: 'Panchavati',
      description: 'Peak pilgrimage movement across Panchavati, Kalaram, and Ramkund precincts.',
      expectedCrowdLevel: 'extreme',
      parkingAdvisory: 'Expect Shahi Snan peak rates and pedestrian-only ghat corridors. Arrive before 06:30 IST.',
      status: 'scheduled',
      createdBy: 'system',
      createdAt: '2026-12-01T00:00:00+05:30',
      updatedAt: '2026-12-01T00:00:00+05:30',
    },
    {
      id: 'evt-parvani-tapovan',
      tenantId,
      title: 'Tapovan & Sadhugram Parvani Gatherings',
      category: 'parvani',
      date: '2027-08-22',
      startTime: '06:00',
      endTime: '21:00',
      locationArea: 'Tapovan',
      description: 'Akhada cultural congregations and evening Godavari Aarti at Tapovan.',
      expectedCrowdLevel: 'high',
      parkingAdvisory: 'Two-wheelers and compact cars advised near Tapovan outer driveways.',
      status: 'scheduled',
      createdBy: 'system',
      createdAt: '2026-12-01T00:00:00+05:30',
      updatedAt: '2026-12-01T00:00:00+05:30',
    },
    {
      id: 'evt-trimbak-snan',
      tenantId,
      title: 'Trimbakeshwar Kushavarta Snan Advisory',
      category: 'advisory',
      date: '2027-09-05',
      startTime: '05:00',
      endTime: '17:00',
      locationArea: 'Trimbak Road',
      description: 'Managed park-and-shuttle traffic window along the Nashik–Trimbakeshwar Mahamarg.',
      expectedCrowdLevel: 'high',
      parkingAdvisory: 'Reserve satellite parking along Trimbak Road before entering ghat checkpoints.',
      status: 'scheduled',
      createdBy: 'system',
      createdAt: '2026-12-01T00:00:00+05:30',
      updatedAt: '2026-12-01T00:00:00+05:30',
    },
  ];
}

function buildVisitorsFromUsers(users: User[]): VisitorRecord[] {
  return users
    .filter((u) => u.role === 'visitor' && u.status !== 'deleted')
    .map((u, idx) => ({
      id: `vis-${idx + 1}`,
      tenantId: u.tenantId,
      userId: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      defaultVehicleNumber: u.defaultVehicleNumber,
      preferredLanguage: u.preferredLanguage ?? 'en',
      status: u.status,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt ?? u.createdAt,
    }));
}

async function seedMongo(
  db: DatabaseClient,
  tenantId: string,
  options: { demoPassword?: string; updateDemoPasswords?: boolean }
): Promise<void> {
  const mdb = db.mongo!.db;

  const areaCount = await mdb.collection<ManagedArea>('areas').countDocuments({ tenantId });
  if (areaCount === 0) {
    await mdb.collection<ManagedArea>('areas').insertMany(
      AREAS.map((a) => ({ ...a, tenantId, active: true }))
    );
  }

  const eventCount = await mdb.collection<KumbhEvent>('events').countDocuments({ tenantId });
  if (eventCount === 0) {
    await mdb.collection<KumbhEvent>('events').insertMany(buildEvents(tenantId));
  }

  const explicitPassword = (options.demoPassword || process.env.SEED_DEMO_PASSWORD || '').trim();
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && explicitPassword.length < 12) {
    logger.warn('seed_users_skipped_insecure_or_missing_password', {
      tenantId,
      reason: 'Set SEED_DEMO_PASSWORD (12+ chars) if initial seeding of demo/admin users is intended in production.',
    });
    return;
  }

  const demoPass = explicitPassword || 'Kumbh2027!';
  const adminPass = explicitPassword || 'Admin2027!';
  const visitorHash = hashPassword(demoPass);
  const adminHash = hashPassword(adminPass);

  const userCount = await mdb.collection<User>('users').countDocuments({ tenantId });
  if (userCount > 0) {
    if (options.updateDemoPasswords) {
      await mdb
        .collection<User>('users')
        .updateMany({ tenantId, role: { $in: ['visitor', 'owner'] } }, { $set: { passwordHash: visitorHash } });
      await mdb
        .collection<User>('users')
        .updateMany({ tenantId, role: 'admin' }, { $set: { passwordHash: adminHash } });
    }
    const visCount = await mdb.collection<VisitorRecord>('visitors').countDocuments({ tenantId });
    if (visCount === 0) {
      const existingVisitors = await mdb
        .collection<User>('users')
        .find({ tenantId, role: 'visitor', status: { $ne: 'deleted' } }, { projection: { _id: 0 } })
        .toArray();
      if (existingVisitors.length > 0) {
        await mdb.collection<VisitorRecord>('visitors').insertMany(buildVisitorsFromUsers(existingVisitors));
      }
    }
    return;
  }

  const seededUsers = buildUsers(tenantId, visitorHash, adminHash);
  await mdb.collection<User>('users').insertMany(seededUsers);
  const seededVisitors = buildVisitorsFromUsers(seededUsers);
  if (seededVisitors.length > 0) {
    await mdb.collection<VisitorRecord>('visitors').insertMany(seededVisitors);
  }
  await mdb.collection<ParkingSpace>('parking_spaces').insertMany(buildListings(tenantId));
  await mdb.collection<Booking>('bookings').insertMany(buildBookings(tenantId));
  await mdb.collection<AuditLogEntry>('audit_logs').insertMany(buildAudits(tenantId));
  await mdb.collection<AbuseReport>('abuse_reports').insertMany(buildReports(tenantId));
  await mdb.collection<InAppNotification>('notifications').insertMany(buildNotifications(tenantId));
}

export async function seedDatabaseIfEmpty(
  db: DatabaseClient,
  tenantId: string,
  options: { demoPassword?: string; updateDemoPasswords?: boolean } = {}
): Promise<void> {
  if (db.client === 'mongodb' && db.mongo) {
    await seedMongo(db, tenantId, options);
    return;
  }

  const existingArea = await db.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM areas WHERE tenant_id = ?',
    [tenantId]
  );

  if ((existingArea?.cnt ?? 0) === 0) {
    for (const a of AREAS) {
      await db.execute(
        'INSERT INTO areas (id, tenant_id, name, zone_note, active) VALUES (?, ?, ?, ?, 1)',
        [a.id, tenantId, a.name, a.zoneNote]
      );
    }
  }

  const existingEvents = await db.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM events WHERE tenant_id = ?',
    [tenantId]
  );
  if ((existingEvents?.cnt ?? 0) === 0) {
    for (const ev of buildEvents(tenantId)) {
      await db.execute(
        `INSERT INTO events (
          id, tenant_id, title, category, event_date, start_time, end_time,
          location_area, description, expected_crowd_level, parking_advisory,
          status, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ev.id,
          ev.tenantId,
          ev.title,
          ev.category,
          ev.date,
          ev.startTime,
          ev.endTime,
          ev.locationArea,
          ev.description,
          ev.expectedCrowdLevel,
          ev.parkingAdvisory,
          ev.status,
          ev.createdBy,
          ev.createdAt,
          ev.updatedAt,
        ]
      );
    }
  }

  const existingUser = await db.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM users WHERE tenant_id = ?',
    [tenantId]
  );

  const explicitPassword = (options.demoPassword || process.env.SEED_DEMO_PASSWORD || '').trim();
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && explicitPassword.length < 12) {
    logger.warn('seed_users_skipped_insecure_or_missing_password', {
      tenantId,
      reason: 'Set SEED_DEMO_PASSWORD (12+ chars) if initial seeding of demo/admin users is intended in production.',
    });
    return;
  }

  const demoPass = explicitPassword || 'Kumbh2027!';
  const adminPass = explicitPassword || 'Admin2027!';
  const visitorHash = hashPassword(demoPass);
  const adminHash = hashPassword(adminPass);

  if ((existingUser?.cnt ?? 0) > 0) {
    if (options.updateDemoPasswords) {
      await db.execute(
        "UPDATE users SET password_hash = ? WHERE tenant_id = ? AND role IN ('visitor', 'owner')",
        [visitorHash, tenantId]
      );
      await db.execute(
        "UPDATE users SET password_hash = ? WHERE tenant_id = ? AND role = 'admin'",
        [adminHash, tenantId]
      );
    }
    const existingVisitors = await db.queryOne<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM visitors WHERE tenant_id = ?',
      [tenantId]
    );
    if ((existingVisitors?.cnt ?? 0) === 0) {
      const visitorUsers = await db.query<{
        id: string;
        tenant_id: string;
        name: string;
        email: string;
        phone: string;
        default_vehicle_number: string | null;
        preferred_language: 'en' | 'mr' | 'hi';
        status: 'active' | 'suspended' | 'deleted';
        created_at: string;
      }>("SELECT * FROM users WHERE tenant_id = ? AND role = 'visitor' AND status != 'deleted'", [
        tenantId,
      ]);
      for (const [idx, u] of visitorUsers.entries()) {
        await db.execute(
          `INSERT INTO visitors (
            id, tenant_id, user_id, name, email, phone, default_vehicle_number,
            preferred_language, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            `vis-${idx + 1}`,
            u.tenant_id,
            u.id,
            u.name,
            u.email.toLowerCase(),
            u.phone,
            u.default_vehicle_number ?? null,
            u.preferred_language ?? 'en',
            u.status,
            u.created_at,
            u.created_at,
          ]
        );
      }
    }
    return;
  }

  const seededUsers = buildUsers(tenantId, visitorHash, adminHash);
  for (const u of seededUsers) {
    await db.execute(
      `INSERT INTO users (id, tenant_id, name, email, phone, password_hash, role, status, default_vehicle_number, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        u.id,
        u.tenantId,
        u.name,
        u.email,
        u.phone,
        u.passwordHash,
        u.role,
        u.status,
        u.defaultVehicleNumber ?? null,
        u.createdAt,
      ]
    );
  }
  for (const v of buildVisitorsFromUsers(seededUsers)) {
    await db.execute(
      `INSERT INTO visitors (
        id, tenant_id, user_id, name, email, phone, default_vehicle_number,
        preferred_language, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        v.id,
        v.tenantId,
        v.userId,
        v.name,
        v.email.toLowerCase(),
        v.phone,
        v.defaultVehicleNumber ?? null,
        v.preferredLanguage ?? 'en',
        v.status,
        v.createdAt,
        v.updatedAt,
      ]
    );
  }

  for (const s of buildListings(tenantId)) {
    await db.execute(
      `INSERT INTO parking_spaces (
        id, tenant_id, owner_id, title, area, landmark_note, description,
        vehicle_type, price_per_hour, capacity, status, available,
        suspended_by_admin, rejection_reason, approx_lat, approx_lng, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        s.id,
        s.tenantId,
        s.ownerId,
        s.title,
        s.area,
        s.landmarkNote,
        s.description,
        s.vehicleType,
        s.pricePerHour,
        s.capacity,
        s.status,
        s.available ? 1 : 0,
        s.suspendedByAdmin ? 1 : 0,
        s.rejectionReason ?? null,
        s.approxCoords?.lat ?? null,
        s.approxCoords?.lng ?? null,
        s.createdAt,
        s.updatedAt,
      ]
    );
  }

  for (const b of buildBookings(tenantId)) {
    await db.execute(
      `INSERT INTO bookings (
        id, tenant_id, reference_code, parking_id, visitor_id, booking_date,
        start_time, end_time, vehicle_number, status, estimated_amount_inr,
        decision_reason, flagged_for_admin_review, idempotency_key, created_at, decided_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [
        b.id,
        b.tenantId,
        b.referenceCode,
        b.parkingId,
        b.visitorId,
        b.date,
        b.startTime,
        b.endTime,
        b.vehicleNumber,
        b.status,
        b.estimatedAmountInr,
        b.decisionReason ?? null,
        b.idempotencyKey,
        b.createdAt,
        b.decidedAt ?? null,
      ]
    );
  }

  for (const a of buildAudits(tenantId)) {
    await db.execute(
      `INSERT INTO audit_logs (
        id, tenant_id, actor_id, actor_name, actor_role, action,
        target_type, target_id, target_label, old_value, new_value, reason, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        a.id,
        a.tenantId,
        a.actorId,
        a.actorName,
        a.actorRole,
        a.action,
        a.targetType,
        a.targetId,
        a.targetLabel,
        a.oldValue ?? null,
        a.newValue ?? null,
        a.reason ?? null,
        a.timestamp,
      ]
    );
  }

  for (const r of buildReports(tenantId)) {
    await db.execute(
      `INSERT INTO abuse_reports (
        id, tenant_id, target_type, target_id, target_label,
        reporter_ids_json, reasons_json, report_count, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        r.id,
        r.tenantId,
        r.targetType,
        r.targetId,
        r.targetLabel,
        JSON.stringify(r.reporterIds),
        JSON.stringify(r.reasons),
        r.reportCount,
        r.status,
        r.createdAt,
        r.updatedAt,
      ]
    );
  }

  for (const n of buildNotifications(tenantId)) {
    await db.execute(
      `INSERT INTO notifications (id, tenant_id, user_id, title, message, variant, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      [n.id, n.tenantId, n.userId, n.title, n.message, n.variant, n.createdAt]
    );
  }
}
