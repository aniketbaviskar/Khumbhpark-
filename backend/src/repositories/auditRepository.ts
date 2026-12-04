import { DbExecutor } from '../config/database.ts';
import { Actor, ActorRole, AuditLogEntry } from '../models/types.ts';
import { generateId } from '../utils/crypto.ts';

interface AuditRow {
  id: string;
  tenant_id: string;
  actor_id: string;
  actor_name: string;
  actor_role: ActorRole;
  action: string;
  target_type: AuditLogEntry['targetType'];
  target_id: string;
  target_label: string;
  old_value: string | null;
  new_value: string | null;
  reason: string | null;
  timestamp: string;
}

function mapAuditRow(row: AuditRow): AuditLogEntry {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    actorId: row.actor_id,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    targetLabel: row.target_label,
    oldValue: row.old_value ?? undefined,
    newValue: row.new_value ?? undefined,
    reason: row.reason ?? undefined,
    timestamp: row.timestamp,
  };
}

export const auditRepository = {
  async append(
    db: DbExecutor,
    actor: Actor,
    entry: {
      action: string;
      targetType: AuditLogEntry['targetType'];
      targetId: string;
      targetLabel: string;
      oldValue?: string;
      newValue?: string;
      reason?: string;
    }
  ): Promise<AuditLogEntry> {
    const full: AuditLogEntry = {
      id: generateId('audit'),
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      targetLabel: entry.targetLabel,
      oldValue: entry.oldValue,
      newValue: entry.newValue,
      reason: entry.reason,
      timestamp: new Date().toISOString(),
    };

    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<AuditLogEntry>('audit_logs')
        .insertOne({ ...full }, { session: db.mongo.session });
      return full;
    }

    await db.execute(
      `INSERT INTO audit_logs (
        id, tenant_id, actor_id, actor_name, actor_role, action,
        target_type, target_id, target_label, old_value, new_value, reason, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        full.id,
        full.tenantId,
        full.actorId,
        full.actorName,
        full.actorRole,
        full.action,
        full.targetType,
        full.targetId,
        full.targetLabel,
        full.oldValue ?? null,
        full.newValue ?? null,
        full.reason ?? null,
        full.timestamp,
      ]
    );

    return full;
  },

  async list(db: DbExecutor, actor: Actor, limit = 200): Promise<AuditLogEntry[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<AuditLogEntry>('audit_logs')
        .find({ tenantId: actor.tenantId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ timestamp: -1 })
        .limit(limit)
        .toArray();
    }

    const rows = await db.query<AuditRow>(
      `SELECT * FROM audit_logs WHERE tenant_id = ? ORDER BY timestamp DESC LIMIT ?`,
      [actor.tenantId, limit]
    );
    return rows.map(mapAuditRow);
  },
};
