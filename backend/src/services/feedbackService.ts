import { DatabaseClient } from '../config/database.ts';
import {
  Actor,
  FeedbackCategory,
  FeedbackEntry,
  FeedbackStatus,
} from '../models/types.ts';
import { feedbackRepository } from '../repositories/feedbackRepository.ts';
import { userRepository } from '../repositories/userRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { AuditService } from './auditService.ts';

export class FeedbackService {
  private readonly db: DatabaseClient;
  private readonly auditService: AuditService;

  constructor(db: DatabaseClient, auditService: AuditService) {
    this.db = db;
    this.auditService = auditService;
  }

  async create(
    actor: Actor,
    input: {
      category: FeedbackCategory;
      rating: number;
      subject: string;
      message: string;
      bookingRef?: string;
    }
  ): Promise<FeedbackEntry> {
    if (actor.role === 'guest') {
      throw AppError.unauthorized('Sign in to submit platform feedback.');
    }
    const user = await userRepository.findById(this.db, actor.tenantId, actor.id);
    if (!user || user.status === 'deleted') {
      throw AppError.notFound('User account not found.');
    }

    const nowIso = new Date().toISOString();
    const created = await feedbackRepository.create(this.db, {
      id: generateId('fbk'),
      tenantId: actor.tenantId,
      userId: user.id,
      authorName: user.name,
      authorEmail: user.email,
      role: user.role,
      category: input.category,
      rating: input.rating,
      subject: input.subject,
      message: input.message,
      bookingRef: input.bookingRef,
      status: 'new',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await this.auditService.record(this.db, actor, {
      action: 'feedback.submitted',
      targetType: 'system',
      targetId: created.id,
      targetLabel: created.subject,
      newValue: `${created.category} (${created.rating}/5)`,
    });

    return created;
  }

  async listMine(actor: Actor): Promise<FeedbackEntry[]> {
    return feedbackRepository.listByUser(this.db, actor.tenantId, actor.id);
  }

  async listForAdmin(
    actor: Actor,
    filters: { status?: string; category?: string } = {}
  ): Promise<FeedbackEntry[]> {
    return feedbackRepository.listForAdmin(this.db, actor.tenantId, filters);
  }

  async updateStatus(
    actor: Actor,
    id: string,
    status: FeedbackStatus,
    adminNote?: string
  ): Promise<FeedbackEntry> {
    return this.db.withTransaction(async (tx) => {
      const existing = await feedbackRepository.findById(tx, actor.tenantId, id);
      if (!existing) throw AppError.notFound('Feedback entry not found.');

      const updated = await feedbackRepository.updateStatus(
        tx,
        actor.tenantId,
        id,
        status,
        actor.id,
        adminNote
      );
      if (!updated) throw AppError.notFound('Feedback entry not found.');

      await this.auditService.record(tx, actor, {
        action: 'feedback.updated',
        targetType: 'system',
        targetId: updated.id,
        targetLabel: updated.subject,
        oldValue: existing.status,
        newValue: status,
        reason: adminNote,
      });

      return updated;
    });
  }

  async remove(actor: Actor, id: string): Promise<void> {
    const existing = await feedbackRepository.findById(this.db, actor.tenantId, id);
    if (!existing) throw AppError.notFound('Feedback entry not found.');
    if (actor.role !== 'admin' && existing.userId !== actor.id) {
      throw AppError.forbidden('Forbidden: you cannot delete another user feedback entry.');
    }
    await feedbackRepository.remove(this.db, actor.tenantId, id);
  }
}
