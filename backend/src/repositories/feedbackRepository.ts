import { DbExecutor } from '../config/database.ts';
import { FeedbackCategory, FeedbackEntry, FeedbackStatus, UserRole } from '../models/types.ts';

interface FeedbackRow {
  id: string;
  tenant_id: string;
  user_id: string;
  author_name: string;
  author_email: string;
  role: UserRole;
  category: FeedbackCategory;
  rating: number;
  subject: string;
  message: string;
  booking_ref: string | null;
  status: FeedbackStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
}

function mapFeedbackRow(row: FeedbackRow): FeedbackEntry {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id,
    authorName: row.author_name,
    authorEmail: row.author_email,
    role: row.role,
    category: row.category,
    rating: Number(row.rating),
    subject: row.subject,
    message: row.message,
    bookingRef: row.booking_ref ?? undefined,
    status: row.status,
    adminNote: row.admin_note ?? undefined,
    reviewedBy: row.reviewed_by ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const feedbackRepository = {
  async create(db: DbExecutor, entry: FeedbackEntry): Promise<FeedbackEntry> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<FeedbackEntry>('feedback')
        .insertOne({ ...entry }, { session: db.mongo.session });
      return entry;
    }

    await db.execute(
      `INSERT INTO feedback (
        id, tenant_id, user_id, author_name, author_email, role, category,
        rating, subject, message, booking_ref, status, admin_note, reviewed_by,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.id,
        entry.tenantId,
        entry.userId,
        entry.authorName,
        entry.authorEmail,
        entry.role,
        entry.category,
        entry.rating,
        entry.subject,
        entry.message,
        entry.bookingRef ?? null,
        entry.status,
        entry.adminNote ?? null,
        entry.reviewedBy ?? null,
        entry.createdAt,
        entry.updatedAt,
      ]
    );
    return entry;
  },

  async findById(db: DbExecutor, tenantId: string, id: string): Promise<FeedbackEntry | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<FeedbackEntry>('feedback')
        .findOne({ tenantId, id }, { projection: { _id: 0 }, session: db.mongo.session });
    }

    const row = await db.queryOne<FeedbackRow>(
      'SELECT * FROM feedback WHERE tenant_id = ? AND id = ?',
      [tenantId, id]
    );
    return row ? mapFeedbackRow(row) : null;
  },

  async listByUser(db: DbExecutor, tenantId: string, userId: string): Promise<FeedbackEntry[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<FeedbackEntry>('feedback')
        .find({ tenantId, userId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ createdAt: -1 })
        .toArray();
    }

    const rows = await db.query<FeedbackRow>(
      'SELECT * FROM feedback WHERE tenant_id = ? AND user_id = ? ORDER BY created_at DESC',
      [tenantId, userId]
    );
    return rows.map(mapFeedbackRow);
  },

  async listForAdmin(
    db: DbExecutor,
    tenantId: string,
    filters: { status?: string; category?: string } = {}
  ): Promise<FeedbackEntry[]> {
    let items: FeedbackEntry[];
    if (db.client === 'mongodb' && db.mongo) {
      items = await db.mongo.db
        .collection<FeedbackEntry>('feedback')
        .find({ tenantId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ createdAt: -1 })
        .toArray();
    } else {
      const rows = await db.query<FeedbackRow>(
        'SELECT * FROM feedback WHERE tenant_id = ? ORDER BY created_at DESC',
        [tenantId]
      );
      items = rows.map(mapFeedbackRow);
    }

    return items.filter((f) => {
      if (filters.status && filters.status !== 'all' && f.status !== filters.status) return false;
      if (filters.category && filters.category !== 'all' && f.category !== filters.category) return false;
      return true;
    });
  },

  async updateStatus(
    db: DbExecutor,
    tenantId: string,
    id: string,
    status: FeedbackStatus,
    reviewedBy: string,
    adminNote?: string
  ): Promise<FeedbackEntry | null> {
    const updatedAt = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db.collection<FeedbackEntry>('feedback').updateOne(
        { tenantId, id },
        { $set: { status, reviewedBy, adminNote, updatedAt } },
        { session: db.mongo.session }
      );
      return this.findById(db, tenantId, id);
    }

    await db.execute(
      `UPDATE feedback
       SET status = ?, reviewed_by = ?, admin_note = ?, updated_at = ?
       WHERE tenant_id = ? AND id = ?`,
      [status, reviewedBy, adminNote ?? null, updatedAt, tenantId, id]
    );
    return this.findById(db, tenantId, id);
  },

  async remove(db: DbExecutor, tenantId: string, id: string): Promise<boolean> {
    if (db.client === 'mongodb' && db.mongo) {
      const res = await db.mongo.db
        .collection<FeedbackEntry>('feedback')
        .deleteOne({ tenantId, id }, { session: db.mongo.session });
      return res.deletedCount > 0;
    }

    const res = await db.execute('DELETE FROM feedback WHERE tenant_id = ? AND id = ?', [tenantId, id]);
    return res.changes > 0;
  },
};
