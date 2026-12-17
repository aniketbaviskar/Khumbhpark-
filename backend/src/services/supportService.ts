import crypto from 'crypto';
import { DatabaseClient } from '../config/database.ts';
import { Actor, SupportMessage } from '../models/types.ts';
import { supportRepository } from '../repositories/supportRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { isValidEmail } from '../validators/schemas.ts';
import { AuditService } from './auditService.ts';

const ALLOWED_TOPICS = new Set<SupportMessage['topic']>(['booking', 'partner', 'complaint', 'other']);

export class SupportService {
  private readonly db: DatabaseClient;
  private readonly auditService: AuditService;

  constructor(db: DatabaseClient, auditService: AuditService) {
    this.db = db;
    this.auditService = auditService;
  }

  async submitMessage(
    actor: Actor,
    input: {
      name: string;
      email: string;
      topic: string;
      message: string;
    }
  ): Promise<SupportMessage> {
    const name = (input.name || '').trim();
    const email = (input.email || '').trim().toLowerCase();
    const topic = ALLOWED_TOPICS.has(input.topic as SupportMessage['topic'])
      ? (input.topic as SupportMessage['topic'])
      : 'other';
    const message = (input.message || '').trim();

    if (name.length < 2 || name.length > 120) {
      throw AppError.validation('Please enter your name (2–120 characters).');
    }
    if (!isValidEmail(email)) {
      throw AppError.validation('Please enter a valid email address.');
    }
    if (message.length < 10 || message.length > 2000) {
      throw AppError.validation('Message must be between 10 and 2000 characters.');
    }

    const nowIso = new Date().toISOString();
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const num = crypto.randomInt(1000, 9999);
    const record: SupportMessage = {
      id: generateId('sup'),
      tenantId: actor.tenantId,
      referenceCode: `KP-SUP-${num}${suffix}`,
      userId: actor.role !== 'guest' ? actor.id : undefined,
      name,
      email,
      topic,
      message,
      status: 'open',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await supportRepository.create(this.db, record);

    if (actor.role !== 'guest') {
      await this.auditService.record(this.db, actor, {
        action: 'support.submitted',
        targetType: 'system',
        targetId: record.id,
        targetLabel: `${record.referenceCode} (${topic})`,
      });
    }

    return record;
  }

  async listForAdmin(actor: Actor): Promise<SupportMessage[]> {
    return supportRepository.listForAdmin(this.db, actor.tenantId);
  }

  async resolve(
    actor: Actor,
    id: string,
    status: 'in_progress' | 'resolved',
    note: string
  ): Promise<SupportMessage> {
    if (!note.trim()) {
      throw AppError.validation('Resolution note is required.');
    }
    const existing = await supportRepository.findById(this.db, actor.tenantId, id);
    if (!existing) {
      throw AppError.notFound('Support ticket not found.');
    }
    const updated = await supportRepository.updateStatus(
      this.db,
      actor.tenantId,
      id,
      status,
      actor.id,
      note.trim()
    );
    if (!updated) throw AppError.notFound('Support ticket not found.');

    await this.auditService.record(this.db, actor, {
      action: `support.${status}`,
      targetType: 'system',
      targetId: existing.id,
      targetLabel: existing.referenceCode,
      oldValue: existing.status,
      newValue: status,
      reason: note.trim(),
    });

    return updated;
  }
}
