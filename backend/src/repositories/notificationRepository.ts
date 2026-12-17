import { DbExecutor } from '../config/database.ts';
import { Actor, InAppNotification } from '../models/types.ts';
import { generateId } from '../utils/crypto.ts';

interface NotificationRow {
  id: string;
  tenant_id: string;
  user_id: string;
  title: string;
  message: string;
  variant: InAppNotification['variant'];
  is_read: number | boolean;
  created_at: string;
}

function mapNotificationRow(row: NotificationRow): InAppNotification {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    userId: row.user_id,
    title: row.title,
    message: row.message,
    variant: row.variant,
    read: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

export const notificationRepository = {
  async create(
    db: DbExecutor,
    tenantId: string,
    input: {
      userId: string;
      title: string;
      message: string;
      variant: InAppNotification['variant'];
    }
  ): Promise<InAppNotification> {
    const notif: InAppNotification = {
      id: generateId('notif'),
      tenantId,
      userId: input.userId,
      title: input.title,
      message: input.message,
      variant: input.variant,
      read: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<InAppNotification>('notifications')
        .insertOne({ ...notif }, { session: db.mongo.session });
      return notif;
    }

    await db.execute(
      `INSERT INTO notifications (id, tenant_id, user_id, title, message, variant, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        notif.id,
        notif.tenantId,
        notif.userId,
        notif.title,
        notif.message,
        notif.variant,
        notif.createdAt,
      ]
    );
    return notif;
  },

  async listForActor(db: DbExecutor, actor: Actor): Promise<InAppNotification[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<InAppNotification>('notifications')
        .find(
          { tenantId: actor.tenantId, userId: actor.id },
          { projection: { _id: 0 }, session: db.mongo.session }
        )
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray();
    }

    const rows = await db.query<NotificationRow>(
      `SELECT * FROM notifications
       WHERE tenant_id = ? AND user_id = ?
       ORDER BY created_at DESC LIMIT 50`,
      [actor.tenantId, actor.id]
    );
    return rows.map(mapNotificationRow);
  },

  async markAllRead(db: DbExecutor, actor: Actor): Promise<void> {
    const updatedAt = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<InAppNotification>('notifications')
        .updateMany(
          { tenantId: actor.tenantId, userId: actor.id, read: false },
          { $set: { read: true, updatedAt } },
          { session: db.mongo.session }
        );
      return;
    }

    await db.execute(
      'UPDATE notifications SET is_read = 1 WHERE tenant_id = ? AND user_id = ? AND is_read = 0',
      [actor.tenantId, actor.id]
    );
  },
};
