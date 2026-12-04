import { DbExecutor } from '../config/database.ts';
import { AbuseReport, Actor, ReportStatus } from '../models/types.ts';
import { generateId } from '../utils/crypto.ts';

interface ReportRow {
  id: string;
  tenant_id: string;
  target_type: 'listing' | 'user';
  target_id: string;
  target_label: string;
  reporter_ids_json: string;
  reasons_json: string;
  report_count: number;
  status: ReportStatus;
  resolution_note: string | null;
  created_at: string;
  updated_at: string;
}

function mapReportRow(row: ReportRow): AbuseReport {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    targetType: row.target_type,
    targetId: row.target_id,
    targetLabel: row.target_label,
    reporterIds: JSON.parse(row.reporter_ids_json) as string[],
    reasons: JSON.parse(row.reasons_json) as string[],
    reportCount: Number(row.report_count),
    status: row.status,
    resolutionNote: row.resolution_note ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const reportRepository = {
  async findActiveByTarget(
    db: DbExecutor,
    tenantId: string,
    targetType: 'listing' | 'user',
    targetId: string
  ): Promise<AbuseReport | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<AbuseReport>('abuse_reports')
        .findOne(
          { tenantId, targetType, targetId, status: { $ne: 'closed' } },
          { projection: { _id: 0 }, session: db.mongo.session }
        );
    }

    const row = await db.queryOne<ReportRow>(
      `SELECT * FROM abuse_reports
       WHERE tenant_id = ? AND target_type = ? AND target_id = ? AND status != 'closed'
       LIMIT 1`,
      [tenantId, targetType, targetId]
    );
    return row ? mapReportRow(row) : null;
  },

  async findById(db: DbExecutor, tenantId: string, id: string): Promise<AbuseReport | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<AbuseReport>('abuse_reports')
        .findOne({ tenantId, id }, { projection: { _id: 0 }, session: db.mongo.session });
    }

    const row = await db.queryOne<ReportRow>(
      'SELECT * FROM abuse_reports WHERE tenant_id = ? AND id = ?',
      [tenantId, id]
    );
    return row ? mapReportRow(row) : null;
  },

  async create(
    db: DbExecutor,
    actor: Actor,
    input: { targetType: 'listing' | 'user'; targetId: string; targetLabel: string; reason: string }
  ): Promise<AbuseReport> {
    const now = new Date().toISOString();
    const report: AbuseReport = {
      id: generateId('report'),
      tenantId: actor.tenantId,
      reporterIds: [actor.id],
      targetType: input.targetType,
      targetId: input.targetId,
      targetLabel: input.targetLabel,
      reasons: [input.reason],
      reportCount: 1,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };

    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<AbuseReport>('abuse_reports')
        .insertOne({ ...report }, { session: db.mongo.session });
      return report;
    }

    await db.execute(
      `INSERT INTO abuse_reports (
        id, tenant_id, target_type, target_id, target_label,
        reporter_ids_json, reasons_json, report_count, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        report.id,
        report.tenantId,
        report.targetType,
        report.targetId,
        report.targetLabel,
        JSON.stringify(report.reporterIds),
        JSON.stringify(report.reasons),
        report.reportCount,
        report.status,
        report.createdAt,
        report.updatedAt,
      ]
    );
    return report;
  },

  async mergeExisting(
    db: DbExecutor,
    existing: AbuseReport,
    actor: Actor,
    reason: string
  ): Promise<AbuseReport> {
    const alreadyReported = existing.reporterIds.includes(actor.id);
    const reporterIds = alreadyReported ? existing.reporterIds : [...existing.reporterIds, actor.id];
    const reasons = [...existing.reasons, reason];
    const reportCount = alreadyReported ? existing.reportCount : existing.reportCount + 1;
    const updatedAt = new Date().toISOString();

    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<AbuseReport>('abuse_reports')
        .updateOne(
          { tenantId: actor.tenantId, id: existing.id },
          { $set: { reporterIds, reasons, reportCount, updatedAt } },
          { session: db.mongo.session }
        );
      return { ...existing, reporterIds, reasons, reportCount, updatedAt };
    }

    await db.execute(
      `UPDATE abuse_reports
       SET reporter_ids_json = ?, reasons_json = ?, report_count = ?, updated_at = ?
       WHERE tenant_id = ? AND id = ?`,
      [
        JSON.stringify(reporterIds),
        JSON.stringify(reasons),
        reportCount,
        updatedAt,
        actor.tenantId,
        existing.id,
      ]
    );

    return {
      ...existing,
      reporterIds,
      reasons,
      reportCount,
      updatedAt,
    };
  },

  async listForAdmin(db: DbExecutor, actor: Actor): Promise<AbuseReport[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<AbuseReport>('abuse_reports')
        .find({ tenantId: actor.tenantId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ updatedAt: -1 })
        .toArray();
    }

    const rows = await db.query<ReportRow>(
      'SELECT * FROM abuse_reports WHERE tenant_id = ? ORDER BY updated_at DESC',
      [actor.tenantId]
    );
    return rows.map(mapReportRow);
  },

  async resolve(
    db: DbExecutor,
    actor: Actor,
    reportId: string,
    status: 'reviewed' | 'closed',
    note: string
  ): Promise<AbuseReport | null> {
    const now = new Date().toISOString();

    if (db.client === 'mongodb' && db.mongo) {
      const res = await db.mongo.db
        .collection<AbuseReport>('abuse_reports')
        .updateOne(
          { tenantId: actor.tenantId, id: reportId },
          { $set: { status, resolutionNote: note, updatedAt: now } },
          { session: db.mongo.session }
        );
      if (res.matchedCount === 0) return null;
      return this.findById(db, actor.tenantId, reportId);
    }

    const res = await db.execute(
      `UPDATE abuse_reports SET status = ?, resolution_note = ?, updated_at = ?
       WHERE tenant_id = ? AND id = ?`,
      [status, note, now, actor.tenantId, reportId]
    );
    if (res.changes === 0) return null;
    return this.findById(db, actor.tenantId, reportId);
  },
};
