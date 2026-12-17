import { DbExecutor } from '../config/database.ts';
import { SupportMessage } from '../models/types.ts';

interface SupportRow {
  id: string;
  tenant_id: string;
  reference_code: string;
  user_id: string | null;
  name: string;
  email: string;
  topic: SupportMessage['topic'];
  message: string;
  status: SupportMessage['status'];
  resolution_note: string | null;
  resolved_by: string | null;
  created_at: string;
  updated_at: string;
}

function mapSupportRow(row: SupportRow): SupportMessage {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    referenceCode: row.reference_code,
    userId: row.user_id ?? undefined,
    name: row.name,
    email: row.email,
    topic: row.topic,
    message: row.message,
    status: row.status,
    resolutionNote: row.resolution_note ?? undefined,
    resolvedBy: row.resolved_by ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const supportRepository = {
  async create(db: DbExecutor, msg: SupportMessage): Promise<SupportMessage> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<SupportMessage>('support_messages')
        .insertOne({ ...msg }, { session: db.mongo.session });
      return msg;
    }
    await db.execute(
      `INSERT INTO support_messages (
        id, tenant_id, reference_code, user_id, name, email, topic, message,
        status, resolution_note, resolved_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        msg.id,
        msg.tenantId,
        msg.referenceCode,
        msg.userId ?? null,
        msg.name,
        msg.email,
        msg.topic,
        msg.message,
        msg.status,
        msg.resolutionNote ?? null,
        msg.resolvedBy ?? null,
        msg.createdAt,
        msg.updatedAt,
      ]
    );
    return msg;
  },

  async findById(
    db: DbExecutor,
    tenantId: string,
    id: string
  ): Promise<SupportMessage | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<SupportMessage>('support_messages')
        .findOne({ tenantId, id }, { projection: { _id: 0 }, session: db.mongo.session });
    }
    const row = await db.queryOne<SupportRow>(
      'SELECT * FROM support_messages WHERE tenant_id = ? AND id = ?',
      [tenantId, id]
    );
    return row ? mapSupportRow(row) : null;
  },

  async listForAdmin(db: DbExecutor, tenantId: string): Promise<SupportMessage[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<SupportMessage>('support_messages')
        .find({ tenantId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ createdAt: -1 })
        .toArray();
    }
    const rows = await db.query<SupportRow>(
      'SELECT * FROM support_messages WHERE tenant_id = ? ORDER BY created_at DESC',
      [tenantId]
    );
    return rows.map(mapSupportRow);
  },

  async updateStatus(
    db: DbExecutor,
    tenantId: string,
    id: string,
    status: SupportMessage['status'],
    resolvedBy: string,
    resolutionNote?: string
  ): Promise<SupportMessage | null> {
    const updatedAt = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db.collection<SupportMessage>('support_messages').updateOne(
        { tenantId, id },
        { $set: { status, resolvedBy, resolutionNote, updatedAt } },
        { session: db.mongo.session }
      );
      return this.findById(db, tenantId, id);
    }
    await db.execute(
      `UPDATE support_messages
       SET status = ?, resolved_by = ?, resolution_note = ?, updated_at = ?
       WHERE tenant_id = ? AND id = ?`,
      [status, resolvedBy, resolutionNote ?? null, updatedAt, tenantId, id]
    );
    return this.findById(db, tenantId, id);
  },
};
