import { DatabaseClient } from '../config/database.ts';
import { AbuseReport, Actor } from '../models/types.ts';
import { listingRepository } from '../repositories/listingRepository.ts';
import { reportRepository } from '../repositories/reportRepository.ts';
import { userRepository } from '../repositories/userRepository.ts';
import { AppError } from '../utils/appError.ts';
import { AuditService } from './auditService.ts';

export class ReportService {
  private readonly db: DatabaseClient;
  private readonly auditService: AuditService;

  constructor(db: DatabaseClient, auditService: AuditService) {
    this.db = db;
    this.auditService = auditService;
  }

  async submit(
    actor: Actor,
    targetType: 'listing' | 'user',
    targetId: string,
    reason: string
  ): Promise<AbuseReport> {
    if (!reason.trim()) {
      throw AppError.validation('Please describe the reason for reporting.');
    }

    return this.db.withTransaction(async (tx) => {
      let targetLabel = targetId;
      if (targetType === 'listing') {
        const listing = await listingRepository.findById(tx, actor.tenantId, targetId);
        if (!listing) throw AppError.notFound('Target listing not found.');
        targetLabel = listing.title;
      } else {
        const user = await userRepository.findById(tx, actor.tenantId, targetId);
        if (!user) throw AppError.notFound('Target user not found.');
        targetLabel = user.name;
      }

      const existing = await reportRepository.findActiveByTarget(
        tx,
        actor.tenantId,
        targetType,
        targetId
      );
      if (existing) {
        return reportRepository.mergeExisting(tx, existing, actor, reason.trim());
      }
      return reportRepository.create(tx, actor, {
        targetType,
        targetId,
        targetLabel,
        reason: reason.trim(),
      });
    });
  }

  async listForAdmin(actor: Actor): Promise<AbuseReport[]> {
    return reportRepository.listForAdmin(this.db, actor);
  }

  async resolve(
    actor: Actor,
    reportId: string,
    status: 'reviewed' | 'closed',
    note: string
  ): Promise<AbuseReport> {
    return this.db.withTransaction(async (tx) => {
      const updated = await reportRepository.resolve(tx, actor, reportId, status, note.trim());
      if (!updated) throw AppError.notFound('Report not found.');

      await this.auditService.record(tx, actor, {
        action: `report.${status}`,
        targetType: 'report',
        targetId: reportId,
        targetLabel: updated.targetLabel,
        reason: note.trim() || `Marked as ${status}`,
      });

      return updated;
    });
  }
}
