import { DbExecutor } from '../config/database.ts';
import {
  Actor,
  ListingAvailabilitySchedule,
  ListingFacilities,
  ListingPricingConfig,
  ListingStatus,
  ManagedArea,
  ParkingPhoto,
  ParkingSpace,
  PublicParkingProjection,
  User,
  VehicleType,
  VerificationType,
  WorkflowStage,
} from '../models/types.ts';
import { formatHostPublicName } from '../utils/time.ts';

interface ListingRow {
  id: string;
  tenant_id: string;
  owner_id: string;
  title: string;
  area: string;
  landmark_note: string;
  description: string;
  vehicle_type: VehicleType;
  price_per_hour: number;
  capacity: number;
  status: ListingStatus;
  available: number | boolean;
  suspended_by_admin: number | boolean;
  rejection_reason: string | null;
  approx_lat: number | null;
  approx_lng: number | null;
  photos_json: string | null;
  workflow_stage?: WorkflowStage | null;
  verification_tier?: VerificationType | null;
  owner_name?: string | null;
  contact_phone?: string | null;
  state?: string | null;
  district?: string | null;
  city?: string | null;
  full_address?: string | null;
  pin_code?: string | null;
  property_type?: ParkingSpace['propertyType'] | null;
  car_capacity?: number | null;
  bike_capacity?: number | null;
  suv_capacity?: number | null;
  other_categories_json?: string | null;
  min_hours?: number | null;
  max_hours?: number | null;
  pricing_json?: string | null;
  facilities_json?: string | null;
  availability_json?: string | null;
  host_user_name?: string | null;
  created_at: string;
  updated_at: string;
}

function parseJsonField<T>(json: string | null | undefined): T | undefined {
  if (!json) return undefined;
  try {
    return JSON.parse(json) as T;
  } catch {
    return undefined;
  }
}

function parsePhotos(json: string | null): ParkingPhoto[] | undefined {
  if (!json) return undefined;
  try {
    const parsed = JSON.parse(json) as ParkingPhoto[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function mapListingRow(row: ListingRow): ParkingSpace {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    ownerId: row.owner_id,
    title: row.title,
    area: row.area,
    landmarkNote: row.landmark_note,
    description: row.description,
    vehicleType: row.vehicle_type,
    pricePerHour: Number(row.price_per_hour),
    capacity: Number(row.capacity),
    status: row.status,
    available: Boolean(row.available),
    suspendedByAdmin: Boolean(row.suspended_by_admin),
    rejectionReason: row.rejection_reason ?? undefined,
    approxCoords:
      row.approx_lat !== null && row.approx_lng !== null
        ? { lat: Number(row.approx_lat), lng: Number(row.approx_lng) }
        : undefined,
    photos: parsePhotos(row.photos_json),
    workflowStage: row.workflow_stage ?? undefined,
    verificationTier: row.verification_tier ?? undefined,
    ownerName: row.owner_name ?? undefined,
    contactPhone: row.contact_phone ?? undefined,
    state: row.state ?? undefined,
    district: row.district ?? undefined,
    city: row.city ?? undefined,
    fullAddress: row.full_address ?? undefined,
    pinCode: row.pin_code ?? undefined,
    propertyType: row.property_type ?? undefined,
    carCapacity: row.car_capacity ?? undefined,
    bikeCapacity: row.bike_capacity ?? undefined,
    suvCapacity: row.suv_capacity ?? undefined,
    otherCategories: parseJsonField<string[]>(row.other_categories_json),
    minHours: row.min_hours ?? undefined,
    maxHours: row.max_hours ?? undefined,
    pricingConfig: parseJsonField<ListingPricingConfig>(row.pricing_json),
    facilities: parseJsonField<ListingFacilities>(row.facilities_json),
    availabilitySchedule: parseJsonField<ListingAvailabilitySchedule>(row.availability_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPublicRow(row: ListingRow): PublicParkingProjection {
  const schedule = parseJsonField<ListingAvailabilitySchedule>(row.availability_json);
  return {
    id: row.id,
    title: row.title,
    area: row.area,
    landmarkNote: row.landmark_note,
    description: row.description,
    vehicleType: row.vehicle_type,
    pricePerHour: Number(row.price_per_hour),
    capacity: Number(row.capacity),
    hostDisplayName: formatHostPublicName(row.host_user_name || row.owner_name || 'Local Host'),
    approxCoords:
      row.approx_lat !== null && row.approx_lng !== null
        ? { lat: Number(row.approx_lat), lng: Number(row.approx_lng) }
        : undefined,
    photos: parsePhotos(row.photos_json),
    verificationTier: row.verification_tier ?? 'private_verified',
    facilities: parseJsonField<ListingFacilities>(row.facilities_json),
    operatingHours:
      schedule?.openTime && schedule?.closeTime
        ? { openTime: schedule.openTime, closeTime: schedule.closeTime }
        : undefined,
    minHours: row.min_hours ?? 1,
    maxHours: row.max_hours ?? 24,
    pricingConfig: parseJsonField<ListingPricingConfig>(row.pricing_json),
    carCapacity: row.car_capacity ?? undefined,
    bikeCapacity: row.bike_capacity ?? undefined,
    suvCapacity: row.suv_capacity ?? undefined,
    otherCategories: parseJsonField<string[]>(row.other_categories_json),
    createdAt: row.created_at,
  };
}

function projectMongoListing(space: ParkingSpace, ownerName: string): PublicParkingProjection {
  return {
    id: space.id,
    title: space.title,
    area: space.area,
    landmarkNote: space.landmarkNote,
    description: space.description,
    vehicleType: space.vehicleType,
    pricePerHour: space.pricePerHour,
    capacity: space.capacity,
    hostDisplayName: formatHostPublicName(ownerName),
    approxCoords: space.approxCoords,
    photos: space.photos,
    verificationTier: space.verificationTier ?? 'private_verified',
    facilities: space.facilities,
    operatingHours:
      space.availabilitySchedule?.openTime && space.availabilitySchedule?.closeTime
        ? {
            openTime: space.availabilitySchedule.openTime,
            closeTime: space.availabilitySchedule.closeTime,
          }
        : undefined,
    minHours: space.minHours ?? 1,
    maxHours: space.maxHours ?? 24,
    pricingConfig: space.pricingConfig,
    carCapacity: space.carCapacity,
    bikeCapacity: space.bikeCapacity,
    suvCapacity: space.suvCapacity,
    otherCategories: space.otherCategories,
    createdAt: space.createdAt,
  };
}

export const listingRepository = {
  async listActiveAreas(db: DbExecutor, tenantId: string): Promise<ManagedArea[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<ManagedArea>('areas')
        .find({ tenantId, active: true }, { projection: { _id: 0 }, session: db.mongo.session })
        .toArray();
    }

    const rows = await db.query<{
      id: string;
      tenant_id: string;
      name: string;
      zone_note: string;
      active: number | boolean;
    }>('SELECT * FROM areas WHERE tenant_id = ? AND active = 1 ORDER BY id ASC', [tenantId]);
    return rows.map((r) => ({
      id: r.id,
      tenantId: r.tenant_id,
      name: r.name,
      zoneNote: r.zone_note,
      active: Boolean(r.active),
    }));
  },

  async listPublic(db: DbExecutor, tenantId: string): Promise<PublicParkingProjection[]> {
    if (db.client === 'mongodb' && db.mongo) {
      const spaces = await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .find(
          { tenantId, status: 'approved', available: true, suspendedByAdmin: false },
          { projection: { _id: 0, _txLock: 0 }, session: db.mongo.session }
        )
        .toArray();
      if (spaces.length === 0) return [];
      const ownerIds = [...new Set(spaces.map((s) => s.ownerId))];
      const owners = await db.mongo.db
        .collection<User>('users')
        .find(
          { tenantId, id: { $in: ownerIds }, status: 'active' },
          { projection: { _id: 0, id: 1, name: 1 }, session: db.mongo.session }
        )
        .toArray();
      const ownerMap = new Map(owners.map((o) => [o.id, o.name]));
      return spaces
        .filter((s) => ownerMap.has(s.ownerId))
        .map((s) => projectMongoListing(s, ownerMap.get(s.ownerId) || 'Local Host'));
    }

    const rows = await db.query<ListingRow>(
      `SELECT p.*, u.name AS host_user_name
       FROM parking_spaces p
       INNER JOIN users u ON u.id = p.owner_id
       WHERE p.tenant_id = ?
         AND p.status = 'approved'
         AND p.available = 1
         AND p.suspended_by_admin = 0
         AND u.status = 'active'`,
      [tenantId]
    );
    return rows.map(mapPublicRow);
  },

  async findPublicById(
    db: DbExecutor,
    tenantId: string,
    id: string
  ): Promise<PublicParkingProjection | null> {
    if (db.client === 'mongodb' && db.mongo) {
      const space = await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .findOne(
          { tenantId, id, status: 'approved', available: true, suspendedByAdmin: false },
          { projection: { _id: 0, _txLock: 0 }, session: db.mongo.session }
        );
      if (!space) return null;
      const owner = await db.mongo.db
        .collection<User>('users')
        .findOne(
          { tenantId, id: space.ownerId, status: 'active' },
          { projection: { _id: 0, name: 1 }, session: db.mongo.session }
        );
      if (!owner) return null;
      return projectMongoListing(space, owner.name);
    }

    const row = await db.queryOne<ListingRow>(
      `SELECT p.*, u.name AS host_user_name
       FROM parking_spaces p
       INNER JOIN users u ON u.id = p.owner_id
       WHERE p.tenant_id = ?
         AND p.id = ?
         AND p.status = 'approved'
         AND p.available = 1
         AND p.suspended_by_admin = 0
         AND u.status = 'active'`,
      [tenantId, id]
    );
    return row ? mapPublicRow(row) : null;
  },

  async findById(
    db: DbExecutor,
    tenantId: string,
    id: string,
    forUpdate = false
  ): Promise<ParkingSpace | null> {
    if (db.client === 'mongodb' && db.mongo) {
      const collection = db.mongo.db.collection<ParkingSpace & { _txLock?: number }>('parking_spaces');
      if (forUpdate && db.mongo.session) {
        return collection.findOneAndUpdate(
          { tenantId, id },
          { $inc: { _txLock: 1 } },
          {
            session: db.mongo.session,
            returnDocument: 'after',
            projection: { _id: 0, _txLock: 0 },
          }
        );
      }
      return collection.findOne(
        { tenantId, id },
        { projection: { _id: 0, _txLock: 0 }, session: db.mongo.session }
      );
    }

    const suffix = forUpdate ? db.forUpdateSuffix() : '';
    const row = await db.queryOne<ListingRow>(
      `SELECT * FROM parking_spaces WHERE tenant_id = ? AND id = ?${suffix}`,
      [tenantId, id]
    );
    return row ? mapListingRow(row) : null;
  },

  async listByOwner(db: DbExecutor, actor: Actor): Promise<ParkingSpace[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .find(
          { tenantId: actor.tenantId, ownerId: actor.id, status: { $ne: 'removed' } },
          { projection: { _id: 0, _txLock: 0 }, session: db.mongo.session }
        )
        .sort({ createdAt: -1 })
        .toArray();
    }

    const rows = await db.query<ListingRow>(
      `SELECT * FROM parking_spaces
       WHERE tenant_id = ? AND owner_id = ? AND status != 'removed'
       ORDER BY created_at DESC`,
      [actor.tenantId, actor.id]
    );
    return rows.map(mapListingRow);
  },

  async findOwnedById(
    db: DbExecutor,
    actor: Actor,
    listingId: string
  ): Promise<ParkingSpace | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .findOne(
          {
            tenantId: actor.tenantId,
            id: listingId,
            ownerId: actor.id,
            status: { $ne: 'removed' },
          },
          { projection: { _id: 0, _txLock: 0 }, session: db.mongo.session }
        );
    }

    const row = await db.queryOne<ListingRow>(
      `SELECT * FROM parking_spaces
       WHERE tenant_id = ? AND id = ? AND owner_id = ? AND status != 'removed'`,
      [actor.tenantId, listingId, actor.id]
    );
    return row ? mapListingRow(row) : null;
  },

  async create(db: DbExecutor, actor: Actor, space: ParkingSpace): Promise<ParkingSpace> {
    if (db.client === 'mongodb' && db.mongo) {
      const doc: ParkingSpace = {
        ...space,
        tenantId: actor.tenantId,
        ownerId: actor.id,
      };
      await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .insertOne({ ...doc }, { session: db.mongo.session });
      return doc;
    }

    await db.execute(
      `INSERT INTO parking_spaces (
        id, tenant_id, owner_id, title, area, landmark_note, description,
        vehicle_type, price_per_hour, capacity, status, available,
        suspended_by_admin, rejection_reason, approx_lat, approx_lng,
        photos_json, workflow_stage, verification_tier, owner_name, contact_phone,
        state, district, city, full_address, pin_code, property_type,
        car_capacity, bike_capacity, suv_capacity, other_categories_json,
        min_hours, max_hours, pricing_json, facilities_json, availability_json,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        space.id,
        actor.tenantId,
        actor.id,
        space.title,
        space.area,
        space.landmarkNote,
        space.description,
        space.vehicleType,
        space.pricePerHour,
        space.capacity,
        space.status,
        space.available ? 1 : 0,
        space.suspendedByAdmin ? 1 : 0,
        space.rejectionReason ?? null,
        space.approxCoords?.lat ?? null,
        space.approxCoords?.lng ?? null,
        space.photos ? JSON.stringify(space.photos) : null,
        space.workflowStage ?? 'pending_verification',
        space.verificationTier ?? 'pending',
        space.ownerName ?? null,
        space.contactPhone ?? null,
        space.state ?? 'Maharashtra',
        space.district ?? 'Nashik',
        space.city ?? 'Nashik',
        space.fullAddress ?? null,
        space.pinCode ?? null,
        space.propertyType ?? 'residential',
        space.carCapacity ?? 0,
        space.bikeCapacity ?? 0,
        space.suvCapacity ?? 0,
        space.otherCategories ? JSON.stringify(space.otherCategories) : null,
        space.minHours ?? 1,
        space.maxHours ?? 24,
        space.pricingConfig ? JSON.stringify(space.pricingConfig) : null,
        space.facilities ? JSON.stringify(space.facilities) : null,
        space.availabilitySchedule ? JSON.stringify(space.availabilitySchedule) : null,
        space.createdAt,
        space.updatedAt,
      ]
    );
    return space;
  },

  async updateOwned(
    db: DbExecutor,
    actor: Actor,
    space: ParkingSpace
  ): Promise<ParkingSpace | null> {
    if (db.client === 'mongodb' && db.mongo) {
      const setObj: Record<string, unknown> = {
        title: space.title,
        area: space.area,
        landmarkNote: space.landmarkNote,
        description: space.description,
        vehicleType: space.vehicleType,
        pricePerHour: space.pricePerHour,
        capacity: space.capacity,
        status: space.status,
        updatedAt: space.updatedAt,
      };
      const unsetObj: Record<string, ''> = {};
      if (space.rejectionReason !== undefined) setObj.rejectionReason = space.rejectionReason;
      else unsetObj.rejectionReason = '';
      if (space.approxCoords !== undefined) setObj.approxCoords = space.approxCoords;
      else unsetObj.approxCoords = '';
      if (space.photos !== undefined) setObj.photos = space.photos;
      else unsetObj.photos = '';

      const res = await db.mongo.db.collection<ParkingSpace>('parking_spaces').updateOne(
        { tenantId: actor.tenantId, id: space.id, ownerId: actor.id },
        Object.keys(unsetObj).length > 0 ? { $set: setObj, $unset: unsetObj } : { $set: setObj },
        { session: db.mongo.session }
      );
      if (res.matchedCount === 0) return null;
      return this.findById(db, actor.tenantId, space.id);
    }

    const res = await db.execute(
      `UPDATE parking_spaces
       SET title = ?, area = ?, landmark_note = ?, description = ?,
           vehicle_type = ?, price_per_hour = ?, capacity = ?, status = ?,
           rejection_reason = ?, approx_lat = ?, approx_lng = ?,
           photos_json = ?, workflow_stage = ?, owner_name = ?, contact_phone = ?,
           state = ?, district = ?, city = ?, full_address = ?, pin_code = ?,
           property_type = ?, car_capacity = ?, bike_capacity = ?, suv_capacity = ?,
           other_categories_json = ?, min_hours = ?, max_hours = ?,
           pricing_json = ?, facilities_json = ?, availability_json = ?,
           updated_at = ?
       WHERE tenant_id = ? AND id = ? AND owner_id = ?`,
      [
        space.title,
        space.area,
        space.landmarkNote,
        space.description,
        space.vehicleType,
        space.pricePerHour,
        space.capacity,
        space.status,
        space.rejectionReason ?? null,
        space.approxCoords?.lat ?? null,
        space.approxCoords?.lng ?? null,
        space.photos ? JSON.stringify(space.photos) : null,
        space.workflowStage ?? 'pending_verification',
        space.ownerName ?? null,
        space.contactPhone ?? null,
        space.state ?? 'Maharashtra',
        space.district ?? 'Nashik',
        space.city ?? 'Nashik',
        space.fullAddress ?? null,
        space.pinCode ?? null,
        space.propertyType ?? 'residential',
        space.carCapacity ?? 0,
        space.bikeCapacity ?? 0,
        space.suvCapacity ?? 0,
        space.otherCategories ? JSON.stringify(space.otherCategories) : null,
        space.minHours ?? 1,
        space.maxHours ?? 24,
        space.pricingConfig ? JSON.stringify(space.pricingConfig) : null,
        space.facilities ? JSON.stringify(space.facilities) : null,
        space.availabilitySchedule ? JSON.stringify(space.availabilitySchedule) : null,
        space.updatedAt,
        actor.tenantId,
        space.id,
        actor.id,
      ]
    );
    if (res.changes === 0) return null;
    return this.findById(db, actor.tenantId, space.id);
  },

  async updateScheduleOwned(
    db: DbExecutor,
    actor: Actor,
    listingId: string,
    schedule: ListingAvailabilitySchedule,
    capacity?: number
  ): Promise<ParkingSpace | null> {
    const now = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      const setObj: Record<string, unknown> = { availabilitySchedule: schedule, updatedAt: now };
      if (capacity !== undefined) setObj.capacity = capacity;
      const res = await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .updateOne(
          { tenantId: actor.tenantId, id: listingId, ownerId: actor.id },
          { $set: setObj },
          { session: db.mongo.session }
        );
      if (res.matchedCount === 0) return null;
      return this.findById(db, actor.tenantId, listingId);
    }

    const res = await db.execute(
      `UPDATE parking_spaces
       SET availability_json = ?, capacity = COALESCE(?, capacity), updated_at = ?
       WHERE tenant_id = ? AND id = ? AND owner_id = ?`,
      [JSON.stringify(schedule), capacity ?? null, now, actor.tenantId, listingId, actor.id]
    );
    if (res.changes === 0) return null;
    return this.findById(db, actor.tenantId, listingId);
  },

  async setAvailabilityOwned(
    db: DbExecutor,
    actor: Actor,
    listingId: string,
    available: boolean
  ): Promise<ParkingSpace | null> {
    const now = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      const res = await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .updateOne(
          { tenantId: actor.tenantId, id: listingId, ownerId: actor.id },
          { $set: { available, updatedAt: now } },
          { session: db.mongo.session }
        );
      if (res.matchedCount === 0) return null;
      return this.findById(db, actor.tenantId, listingId);
    }

    const res = await db.execute(
      `UPDATE parking_spaces SET available = ?, updated_at = ?
       WHERE tenant_id = ? AND id = ? AND owner_id = ?`,
      [available ? 1 : 0, now, actor.tenantId, listingId, actor.id]
    );
    if (res.changes === 0) return null;
    return this.findById(db, actor.tenantId, listingId);
  },

  async softRemoveOwned(db: DbExecutor, actor: Actor, listingId: string): Promise<boolean> {
    const now = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      const res = await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .updateOne(
          { tenantId: actor.tenantId, id: listingId, ownerId: actor.id },
          { $set: { status: 'removed', available: false, updatedAt: now } },
          { session: db.mongo.session }
        );
      return res.matchedCount > 0;
    }

    const res = await db.execute(
      `UPDATE parking_spaces SET status = 'removed', available = 0, updated_at = ?
       WHERE tenant_id = ? AND id = ? AND owner_id = ?`,
      [now, actor.tenantId, listingId, actor.id]
    );
    return res.changes > 0;
  },

  async softRemoveAllByOwner(db: DbExecutor, tenantId: string, ownerId: string): Promise<void> {
    const now = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .updateMany(
          { tenantId, ownerId },
          { $set: { status: 'removed', available: false, updatedAt: now } },
          { session: db.mongo.session }
        );
      return;
    }

    await db.execute(
      `UPDATE parking_spaces SET status = 'removed', available = 0, updated_at = ?
       WHERE tenant_id = ? AND owner_id = ?`,
      [now, tenantId, ownerId]
    );
  },

  async listForAdmin(
    db: DbExecutor,
    actor: Actor,
    filters: { q?: string; status?: string }
  ): Promise<ParkingSpace[]> {
    let allSpaces: ParkingSpace[];
    if (db.client === 'mongodb' && db.mongo) {
      allSpaces = await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .find(
          { tenantId: actor.tenantId, status: { $ne: 'removed' } },
          { projection: { _id: 0, _txLock: 0 }, session: db.mongo.session }
        )
        .sort({ createdAt: -1 })
        .toArray();
    } else {
      const rows = await db.query<ListingRow>(
        "SELECT * FROM parking_spaces WHERE tenant_id = ? AND status != 'removed' ORDER BY created_at DESC",
        [actor.tenantId]
      );
      allSpaces = rows.map(mapListingRow);
    }

    const q = (filters.q || '').trim().toLowerCase();
    const statusFilter = filters.status || 'all';

    return allSpaces.filter((s) => {
      const matchText =
        !q || s.title.toLowerCase().includes(q) || s.area.toLowerCase().includes(q);
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'suspended' ? s.suspendedByAdmin : s.status === statusFilter);
      return matchText && matchStatus;
    });
  },

  async moderateByAdmin(
    db: DbExecutor,
    actor: Actor,
    listingId: string,
    decision: 'approved' | 'rejected',
    reason?: string
  ): Promise<ParkingSpace | null> {
    const now = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      const updateDoc =
        decision === 'rejected' && reason
          ? { $set: { status: decision, rejectionReason: reason, updatedAt: now } }
          : { $set: { status: decision, updatedAt: now }, $unset: { rejectionReason: '' as const } };
      await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .updateOne({ tenantId: actor.tenantId, id: listingId }, updateDoc, {
          session: db.mongo.session,
        });
      return this.findById(db, actor.tenantId, listingId);
    }

    await db.execute(
      `UPDATE parking_spaces
       SET status = ?, rejection_reason = ?, updated_at = ?
       WHERE tenant_id = ? AND id = ?`,
      [
        decision,
        decision === 'rejected' ? reason ?? null : null,
        now,
        actor.tenantId,
        listingId,
      ]
    );
    return this.findById(db, actor.tenantId, listingId);
  },

  async setSuspendedByAdmin(
    db: DbExecutor,
    actor: Actor,
    listingId: string,
    suspended: boolean
  ): Promise<ParkingSpace | null> {
    const now = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .updateOne(
          { tenantId: actor.tenantId, id: listingId },
          { $set: { suspendedByAdmin: suspended, updatedAt: now } },
          { session: db.mongo.session }
        );
      return this.findById(db, actor.tenantId, listingId);
    }

    await db.execute(
      `UPDATE parking_spaces
       SET suspended_by_admin = ?, updated_at = ?
       WHERE tenant_id = ? AND id = ?`,
      [suspended ? 1 : 0, now, actor.tenantId, listingId]
    );
    return this.findById(db, actor.tenantId, listingId);
  },

  async setCapacityByAdmin(
    db: DbExecutor,
    actor: Actor,
    listingId: string,
    capacity: number
  ): Promise<ParkingSpace | null> {
    const now = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .updateOne(
          { tenantId: actor.tenantId, id: listingId },
          { $set: { capacity, updatedAt: now } },
          { session: db.mongo.session }
        );
      return this.findById(db, actor.tenantId, listingId);
    }

    await db.execute(
      `UPDATE parking_spaces
       SET capacity = ?, updated_at = ?
       WHERE tenant_id = ? AND id = ?`,
      [capacity, now, actor.tenantId, listingId]
    );
    return this.findById(db, actor.tenantId, listingId);
  },
};
