import { DbExecutor } from '../config/database.ts';
import { PreferredLanguage, UserStatus, VisitorRecord } from '../models/types.ts';

interface VisitorRow {
  id: string;
  tenant_id: string;
  user_id: string;
  name: string;
  email: string;
  phone: string;
  default_vehicle_number: string | null;
  preferred_language: PreferredLanguage;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

function mapVisitorRow(row: VisitorRow): VisitorRecord {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    defaultVehicleNumber: row.default_vehicle_number ?? undefined,
    preferredLanguage: row.preferred_language ?? 'en',
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const visitorRepository = {
  async upsertFromUser(db: DbExecutor, visitor: VisitorRecord): Promise<VisitorRecord> {
    if (db.client === 'mongodb' && db.mongo) {
      const col = db.mongo.db.collection<VisitorRecord>('visitors');
      const existing = await col.findOne(
        { tenantId: visitor.tenantId, userId: visitor.userId },
        { projection: { _id: 0 }, session: db.mongo.session }
      );
      if (existing) {
        await col.updateOne(
          { tenantId: visitor.tenantId, userId: visitor.userId },
          {
            $set: {
              name: visitor.name,
              email: visitor.email.toLowerCase(),
              phone: visitor.phone,
              defaultVehicleNumber: visitor.defaultVehicleNumber,
              preferredLanguage: visitor.preferredLanguage ?? 'en',
              status: visitor.status,
              updatedAt: visitor.updatedAt,
            },
          },
          { session: db.mongo.session }
        );
        return (await this.findByUserId(db, visitor.tenantId, visitor.userId))!;
      }
      await col.insertOne(
        { ...visitor, email: visitor.email.toLowerCase() },
        { session: db.mongo.session }
      );
      return visitor;
    }

    const existing = await this.findByUserId(db, visitor.tenantId, visitor.userId);
    if (existing) {
      await db.execute(
        `UPDATE visitors
         SET name = ?, email = ?, phone = ?, default_vehicle_number = ?,
             preferred_language = ?, status = ?, updated_at = ?
         WHERE tenant_id = ? AND user_id = ?`,
        [
          visitor.name,
          visitor.email.toLowerCase(),
          visitor.phone,
          visitor.defaultVehicleNumber ?? null,
          visitor.preferredLanguage ?? 'en',
          visitor.status,
          visitor.updatedAt,
          visitor.tenantId,
          visitor.userId,
        ]
      );
      return (await this.findByUserId(db, visitor.tenantId, visitor.userId))!;
    }

    await db.execute(
      `INSERT INTO visitors (
        id, tenant_id, user_id, name, email, phone, default_vehicle_number,
        preferred_language, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        visitor.id,
        visitor.tenantId,
        visitor.userId,
        visitor.name,
        visitor.email.toLowerCase(),
        visitor.phone,
        visitor.defaultVehicleNumber ?? null,
        visitor.preferredLanguage ?? 'en',
        visitor.status,
        visitor.createdAt,
        visitor.updatedAt,
      ]
    );
    return visitor;
  },

  async findById(
    db: DbExecutor,
    tenantId: string,
    id: string
  ): Promise<VisitorRecord | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<VisitorRecord>('visitors')
        .findOne(
          { tenantId, id, status: { $ne: 'deleted' } },
          { projection: { _id: 0 }, session: db.mongo.session }
        );
    }

    const row = await db.queryOne<VisitorRow>(
      "SELECT * FROM visitors WHERE tenant_id = ? AND id = ? AND status != 'deleted'",
      [tenantId, id]
    );
    return row ? mapVisitorRow(row) : null;
  },

  async findByUserId(
    db: DbExecutor,
    tenantId: string,
    userId: string
  ): Promise<VisitorRecord | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<VisitorRecord>('visitors')
        .findOne({ tenantId, userId }, { projection: { _id: 0 }, session: db.mongo.session });
    }

    const row = await db.queryOne<VisitorRow>(
      'SELECT * FROM visitors WHERE tenant_id = ? AND user_id = ?',
      [tenantId, userId]
    );
    return row ? mapVisitorRow(row) : null;
  },

  async list(
    db: DbExecutor,
    tenantId: string,
    filters: { q?: string; status?: string } = {}
  ): Promise<VisitorRecord[]> {
    let rows: VisitorRecord[];
    if (db.client === 'mongodb' && db.mongo) {
      rows = await db.mongo.db
        .collection<VisitorRecord>('visitors')
        .find(
          { tenantId, status: { $ne: 'deleted' } },
          { projection: { _id: 0 }, session: db.mongo.session }
        )
        .sort({ createdAt: -1 })
        .toArray();
    } else {
      const dbRows = await db.query<VisitorRow>(
        "SELECT * FROM visitors WHERE tenant_id = ? AND status != 'deleted' ORDER BY created_at DESC",
        [tenantId]
      );
      rows = dbRows.map(mapVisitorRow);
    }

    const q = (filters.q || '').trim().toLowerCase();
    const statusFilter = filters.status || 'all';
    return rows.filter((v) => {
      const matchesText =
        !q ||
        v.name.toLowerCase().includes(q) ||
        v.email.toLowerCase().includes(q) ||
        (v.defaultVehicleNumber || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || v.status === statusFilter;
      return matchesText && matchesStatus;
    });
  },

  async updateProfileByUserId(
    db: DbExecutor,
    tenantId: string,
    userId: string,
    input: {
      name: string;
      phone: string;
      defaultVehicleNumber?: string;
      preferredLanguage?: PreferredLanguage;
    }
  ): Promise<VisitorRecord | null> {
    const updatedAt = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      const setPayload: Partial<VisitorRecord> = {
        name: input.name,
        phone: input.phone,
        updatedAt,
      };
      if (input.defaultVehicleNumber !== undefined) {
        setPayload.defaultVehicleNumber = input.defaultVehicleNumber;
      }
      if (input.preferredLanguage !== undefined) {
        setPayload.preferredLanguage = input.preferredLanguage;
      }
      await db.mongo.db.collection<VisitorRecord>('visitors').updateOne(
        { tenantId, userId, status: { $ne: 'deleted' } },
        { $set: setPayload },
        { session: db.mongo.session }
      );
      return this.findByUserId(db, tenantId, userId);
    }

    await db.execute(
      `UPDATE visitors
       SET name = ?,
           phone = ?,
           default_vehicle_number = COALESCE(?, default_vehicle_number),
           preferred_language = COALESCE(?, preferred_language),
           updated_at = ?
       WHERE tenant_id = ? AND user_id = ? AND status != 'deleted'`,
      [
        input.name,
        input.phone,
        input.defaultVehicleNumber ?? null,
        input.preferredLanguage ?? null,
        updatedAt,
        tenantId,
        userId,
      ]
    );
    return this.findByUserId(db, tenantId, userId);
  },

  async setStatusByUserId(
    db: DbExecutor,
    tenantId: string,
    userId: string,
    status: UserStatus
  ): Promise<VisitorRecord | null> {
    const updatedAt = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<VisitorRecord>('visitors')
        .updateOne({ tenantId, userId }, { $set: { status, updatedAt } }, { session: db.mongo.session });
      return this.findByUserId(db, tenantId, userId);
    }

    await db.execute(
      'UPDATE visitors SET status = ?, updated_at = ? WHERE tenant_id = ? AND user_id = ?',
      [status, updatedAt, tenantId, userId]
    );
    return this.findByUserId(db, tenantId, userId);
  },

  async anonymizeByUserId(db: DbExecutor, tenantId: string, userId: string): Promise<void> {
    const updatedAt = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db.collection<VisitorRecord>('visitors').updateOne(
        { tenantId, userId },
        {
          $set: {
            name: 'Deleted Visitor',
            email: `deleted_${userId}@anonymised.local`,
            phone: '0000000000',
            status: 'deleted',
            updatedAt,
          },
          $unset: { defaultVehicleNumber: '' },
        },
        { session: db.mongo.session }
      );
      return;
    }

    await db.execute(
      `UPDATE visitors
       SET name = 'Deleted Visitor',
           email = ?,
           phone = '0000000000',
           default_vehicle_number = NULL,
           status = 'deleted',
           updated_at = ?
       WHERE tenant_id = ? AND user_id = ?`,
      [`deleted_${userId}@anonymised.local`, updatedAt, tenantId, userId]
    );
  },
};
