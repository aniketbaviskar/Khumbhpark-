import { DbExecutor } from '../config/database.ts';
import { CrowdLevel, EventCategory, EventStatus, KumbhEvent } from '../models/types.ts';

interface EventRow {
  id: string;
  tenant_id: string;
  title: string;
  category: EventCategory;
  event_date: string;
  start_time: string;
  end_time: string;
  location_area: string;
  description: string;
  expected_crowd_level: CrowdLevel;
  parking_advisory: string;
  status: EventStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
}

function mapEventRow(row: EventRow): KumbhEvent {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    title: row.title,
    category: row.category,
    date: row.event_date,
    startTime: row.start_time,
    endTime: row.end_time,
    locationArea: row.location_area,
    description: row.description,
    expectedCrowdLevel: row.expected_crowd_level,
    parkingAdvisory: row.parking_advisory,
    status: row.status,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const eventRepository = {
  async create(db: DbExecutor, event: KumbhEvent): Promise<KumbhEvent> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<KumbhEvent>('events')
        .insertOne({ ...event }, { session: db.mongo.session });
      return event;
    }

    await db.execute(
      `INSERT INTO events (
        id, tenant_id, title, category, event_date, start_time, end_time,
        location_area, description, expected_crowd_level, parking_advisory,
        status, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        event.id,
        event.tenantId,
        event.title,
        event.category,
        event.date,
        event.startTime,
        event.endTime,
        event.locationArea,
        event.description,
        event.expectedCrowdLevel,
        event.parkingAdvisory,
        event.status,
        event.createdBy,
        event.createdAt,
        event.updatedAt,
      ]
    );
    return event;
  },

  async findById(db: DbExecutor, tenantId: string, id: string): Promise<KumbhEvent | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<KumbhEvent>('events')
        .findOne({ tenantId, id }, { projection: { _id: 0 }, session: db.mongo.session });
    }

    const row = await db.queryOne<EventRow>(
      'SELECT * FROM events WHERE tenant_id = ? AND id = ?',
      [tenantId, id]
    );
    return row ? mapEventRow(row) : null;
  },

  async findDuplicateTitleDate(
    db: DbExecutor,
    tenantId: string,
    title: string,
    date: string,
    excludeId?: string
  ): Promise<KumbhEvent | null> {
    const normalizedTitle = title.trim().toLowerCase();
    const list = await this.list(db, tenantId, {});
    return (
      list.find(
        (e) =>
          e.id !== excludeId &&
          e.date === date &&
          e.title.trim().toLowerCase() === normalizedTitle
      ) || null
    );
  },

  async list(
    db: DbExecutor,
    tenantId: string,
    filters: { status?: string; area?: string; category?: string } = {}
  ): Promise<KumbhEvent[]> {
    let items: KumbhEvent[];
    if (db.client === 'mongodb' && db.mongo) {
      items = await db.mongo.db
        .collection<KumbhEvent>('events')
        .find({ tenantId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ date: 1, startTime: 1 })
        .toArray();
    } else {
      const rows = await db.query<EventRow>(
        'SELECT * FROM events WHERE tenant_id = ? ORDER BY event_date ASC, start_time ASC',
        [tenantId]
      );
      items = rows.map(mapEventRow);
    }

    return items.filter((e) => {
      if (filters.status && filters.status !== 'all' && e.status !== filters.status) return false;
      if (filters.area && filters.area !== 'all' && e.locationArea !== filters.area) return false;
      if (filters.category && filters.category !== 'all' && e.category !== filters.category) return false;
      return true;
    });
  },

  async update(
    db: DbExecutor,
    tenantId: string,
    id: string,
    patch: Partial<
      Pick<
        KumbhEvent,
        | 'title'
        | 'category'
        | 'date'
        | 'startTime'
        | 'endTime'
        | 'locationArea'
        | 'description'
        | 'expectedCrowdLevel'
        | 'parkingAdvisory'
        | 'status'
      >
    >
  ): Promise<KumbhEvent | null> {
    const updatedAt = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<KumbhEvent>('events')
        .updateOne({ tenantId, id }, { $set: { ...patch, updatedAt } }, { session: db.mongo.session });
      return this.findById(db, tenantId, id);
    }

    const existing = await this.findById(db, tenantId, id);
    if (!existing) return null;
    const merged: KumbhEvent = { ...existing, ...patch, updatedAt };
    await db.execute(
      `UPDATE events
       SET title = ?, category = ?, event_date = ?, start_time = ?, end_time = ?,
           location_area = ?, description = ?, expected_crowd_level = ?,
           parking_advisory = ?, status = ?, updated_at = ?
       WHERE tenant_id = ? AND id = ?`,
      [
        merged.title,
        merged.category,
        merged.date,
        merged.startTime,
        merged.endTime,
        merged.locationArea,
        merged.description,
        merged.expectedCrowdLevel,
        merged.parkingAdvisory,
        merged.status,
        updatedAt,
        tenantId,
        id,
      ]
    );
    return this.findById(db, tenantId, id);
  },

  async remove(db: DbExecutor, tenantId: string, id: string): Promise<boolean> {
    if (db.client === 'mongodb' && db.mongo) {
      const res = await db.mongo.db
        .collection<KumbhEvent>('events')
        .deleteOne({ tenantId, id }, { session: db.mongo.session });
      return res.deletedCount > 0;
    }

    const res = await db.execute('DELETE FROM events WHERE tenant_id = ? AND id = ?', [tenantId, id]);
    return res.changes > 0;
  },
};
