import { DatabaseClient, DbExecutor } from '../config/database.ts';
import { Actor, AuditLogEntry } from '../models/types.ts';
import { auditRepository } from '../repositories/auditRepository.ts';

export class AuditService {
  private readonly db: DatabaseClient;

  constructor(db: DatabaseClient) {
    this.db = db;
  }

  async record(
    tx: DbExecutor,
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
    return auditRepository.append(tx, actor, entry);
  }

  async listForAdmin(actor: Actor, limit = 200): Promise<AuditLogEntry[]> {
    return auditRepository.list(this.db, actor, limit);
  }
}
