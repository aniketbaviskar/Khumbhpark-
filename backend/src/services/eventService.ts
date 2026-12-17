import { DatabaseClient } from '../config/database.ts';
import {
  Actor,
  CrowdLevel,
  EventCategory,
  EventStatus,
  KumbhEvent,
} from '../models/types.ts';
import { eventRepository } from '../repositories/eventRepository.ts';
import { AppError } from '../utils/appError.ts';
import { generateId } from '../utils/crypto.ts';
import { AuditService } from './auditService.ts';

export class EventService {
  private readonly db: DatabaseClient;
  private readonly auditService: AuditService;

  constructor(db: DatabaseClient, auditService: AuditService) {
    this.db = db;
    this.auditService = auditService;
  }

  async listPublic(
    tenantId: string,
    filters: { status?: string; area?: string; category?: string } = {}
  ): Promise<KumbhEvent[]> {
    const all = await eventRepository.list(this.db, tenantId, filters);
    if (!filters.status) {
      return all.filter((e) => e.status !== 'cancelled');
    }
    return all;
  }

  async getById(tenantId: string, id: string): Promise<KumbhEvent> {
    const ev = await eventRepository.findById(this.db, tenantId, id);
    if (!ev) throw AppError.notFound('Event not found.');
    return ev;
  }

  async create(
    actor: Actor,
    input: {
      title: string;
      category: EventCategory;
      date: string;
      startTime: string;
      endTime: string;
      locationArea: string;
      description: string;
      expectedCrowdLevel: CrowdLevel;
      parkingAdvisory: string;
      status?: EventStatus;
    }
  ): Promise<KumbhEvent> {
    return this.db.withTransaction(async (tx) => {
      const dup = await eventRepository.findDuplicateTitleDate(
        tx,
        actor.tenantId,
        input.title,
        input.date
      );
      if (dup) {
        throw AppError.conflict('An event with this title already exists on that date.', 'EVENT_DUPLICATE');
      }

      const nowIso = new Date().toISOString();
      const created = await eventRepository.create(tx, {
        id: generateId('evt'),
        tenantId: actor.tenantId,
        title: input.title,
        category: input.category,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        locationArea: input.locationArea,
        description: input.description,
        expectedCrowdLevel: input.expectedCrowdLevel,
        parkingAdvisory: input.parkingAdvisory,
        status: input.status ?? 'scheduled',
        createdBy: actor.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      await this.auditService.record(tx, actor, {
        action: 'event.created',
        targetType: 'system',
        targetId: created.id,
        targetLabel: created.title,
        newValue: `${created.date} (${created.locationArea})`,
      });

      return created;
    });
  }

  async update(
    actor: Actor,
    id: string,
    patch: Partial<{
      title: string;
      category: EventCategory;
      date: string;
      startTime: string;
      endTime: string;
      locationArea: string;
      description: string;
      expectedCrowdLevel: CrowdLevel;
      parkingAdvisory: string;
      status: EventStatus;
    }>
  ): Promise<KumbhEvent> {
    return this.db.withTransaction(async (tx) => {
      const existing = await eventRepository.findById(tx, actor.tenantId, id);
      if (!existing) throw AppError.notFound('Event not found.');

      const nextTitle = patch.title ?? existing.title;
      const nextDate = patch.date ?? existing.date;
      if (patch.title !== undefined || patch.date !== undefined) {
        const dup = await eventRepository.findDuplicateTitleDate(
          tx,
          actor.tenantId,
          nextTitle,
          nextDate,
          id
        );
        if (dup) {
          throw AppError.conflict('An event with this title already exists on that date.', 'EVENT_DUPLICATE');
        }
      }

      const updated = await eventRepository.update(tx, actor.tenantId, id, patch);
      if (!updated) throw AppError.notFound('Event not found.');

      await this.auditService.record(tx, actor, {
        action: 'event.updated',
        targetType: 'system',
        targetId: updated.id,
        targetLabel: updated.title,
        oldValue: existing.status,
        newValue: updated.status,
      });

      return updated;
    });
  }

  async remove(actor: Actor, id: string): Promise<void> {
    await this.db.withTransaction(async (tx) => {
      const existing = await eventRepository.findById(tx, actor.tenantId, id);
      if (!existing) throw AppError.notFound('Event not found.');
      const deleted = await eventRepository.remove(tx, actor.tenantId, id);
      if (!deleted) throw AppError.notFound('Event not found.');

      await this.auditService.record(tx, actor, {
        action: 'event.deleted',
        targetType: 'system',
        targetId: existing.id,
        targetLabel: existing.title,
      });
    });
  }
}
