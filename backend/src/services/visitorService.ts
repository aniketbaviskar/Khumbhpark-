import { DatabaseClient } from '../config/database.ts';
import { Actor, PreferredLanguage, UserStatus, VisitorRecord } from '../models/types.ts';
import { bookingRepository } from '../repositories/bookingRepository.ts';
import { userRepository } from '../repositories/userRepository.ts';
import { visitorRepository } from '../repositories/visitorRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { AuditService } from './auditService.ts';

export class VisitorService {
  private readonly db: DatabaseClient;
  private readonly auditService: AuditService;

  constructor(db: DatabaseClient, auditService: AuditService) {
    this.db = db;
    this.auditService = auditService;
  }

  async getOrCreateForActor(actor: Actor): Promise<VisitorRecord> {
    const existing = await visitorRepository.findByUserId(this.db, actor.tenantId, actor.id);
    if (existing && existing.status !== 'deleted') {
      return existing;
    }
    const user = await userRepository.findById(this.db, actor.tenantId, actor.id);
    if (!user || user.status === 'deleted') {
      throw AppError.notFound('Visitor account not found.');
    }
    const nowIso = new Date().toISOString();
    return visitorRepository.upsertFromUser(this.db, {
      id: generateId('vis'),
      tenantId: actor.tenantId,
      userId: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      defaultVehicleNumber: user.defaultVehicleNumber,
      preferredLanguage: user.preferredLanguage ?? 'en',
      status: user.status,
      createdAt: user.createdAt || nowIso,
      updatedAt: nowIso,
    });
  }

  async listAll(
    actor: Actor,
    filters: { q?: string; status?: string }
  ): Promise<VisitorRecord[]> {
    return visitorRepository.list(this.db, actor.tenantId, filters);
  }

  async getById(actor: Actor, visitorId: string): Promise<VisitorRecord> {
    const visitor = await visitorRepository.findById(this.db, actor.tenantId, visitorId);
    if (!visitor) {
      throw AppError.notFound('Visitor record not found.');
    }
    if (actor.role !== 'admin' && visitor.userId !== actor.id) {
      throw AppError.forbidden('Forbidden: you cannot view another visitor record.');
    }
    return visitor;
  }

  async updateMine(
    actor: Actor,
    input: {
      name: string;
      phone: string;
      defaultVehicleNumber?: string;
      preferredLanguage?: PreferredLanguage;
    }
  ): Promise<VisitorRecord> {
    return this.db.withTransaction(async (tx) => {
      await userRepository.updateProfile(tx, actor, input);
      const existing = await visitorRepository.findByUserId(tx, actor.tenantId, actor.id);
      const nowIso = new Date().toISOString();
      if (!existing) {
        const user = await userRepository.findById(tx, actor.tenantId, actor.id);
        if (!user || user.status === 'deleted') {
          throw AppError.notFound('Visitor account not found.');
        }
        return visitorRepository.upsertFromUser(tx, {
          id: generateId('vis'),
          tenantId: actor.tenantId,
          userId: user.id,
          name: input.name,
          email: user.email,
          phone: input.phone,
          defaultVehicleNumber: input.defaultVehicleNumber ?? user.defaultVehicleNumber,
          preferredLanguage: input.preferredLanguage ?? user.preferredLanguage ?? 'en',
          status: user.status,
          createdAt: user.createdAt || nowIso,
          updatedAt: nowIso,
        });
      }

      const updated = await visitorRepository.updateProfileByUserId(
        tx,
        actor.tenantId,
        actor.id,
        input
      );
      if (!updated) throw AppError.notFound('Visitor record not found.');
      return updated;
    });
  }

  async adminUpdateStatus(
    actor: Actor,
    visitorId: string,
    status: Extract<UserStatus, 'active' | 'suspended'>,
    reason: string
  ): Promise<VisitorRecord> {
    return this.db.withTransaction(async (tx) => {
      const existing = await visitorRepository.findById(tx, actor.tenantId, visitorId);
      if (!existing) {
        throw AppError.notFound('Visitor record not found.');
      }
      await userRepository.setStatus(tx, actor.tenantId, existing.userId, status);
      const updated = await visitorRepository.setStatusByUserId(
        tx,
        actor.tenantId,
        existing.userId,
        status
      );
      if (!updated) throw AppError.notFound('Visitor record not found.');

      await this.auditService.record(tx, actor, {
        action: status === 'suspended' ? 'visitor.suspended' : 'visitor.reactivated',
        targetType: 'user',
        targetId: existing.userId,
        targetLabel: existing.name,
        oldValue: existing.status,
        newValue: status,
        reason,
      });

      return updated;
    });
  }

  async deleteMine(actor: Actor): Promise<void> {
    const hasActiveAccepted = await bookingRepository.hasActiveFutureAcceptedForActor(
      this.db,
      actor
    );
    if (hasActiveAccepted) {
      throw AppError.conflict(
        'Cannot delete visitor profile while you have active accepted future bookings.'
      );
    }

    await this.db.withTransaction(async (tx) => {
      await userRepository.anonymizeSelf(tx, actor);
      await visitorRepository.anonymizeByUserId(tx, actor.tenantId, actor.id);
      await this.auditService.record(tx, actor, {
        action: 'visitor.deleted',
        targetType: 'user',
        targetId: actor.id,
        targetLabel: actor.name,
        reason: 'Visitor deleted own profile.',
      });
    });
  }
}
