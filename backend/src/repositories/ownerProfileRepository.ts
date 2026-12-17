import { DbExecutor } from '../config/database.ts';
import {
  DocumentType,
  DocumentVerificationStatus,
  OwnerPayout,
  OwnerProfile,
  ParkingDocument,
  PlatformSettings,
} from '../models/types.ts';

interface OwnerProfileRow {
  user_id: string;
  tenant_id: string;
  property_type: OwnerProfile['propertyType'];
  kyc_status: OwnerProfile['kycStatus'];
  payout_upi: string | null;
  payout_account_note: string | null;
  bank_account_last4?: string | null;
  created_at: string;
  updated_at: string;
}

function maskUpi(upi?: string | null): string | undefined {
  if (!upi) return undefined;
  const atIdx = upi.indexOf('@');
  if (atIdx <= 2) return `***${upi.slice(Math.max(0, atIdx))}`;
  return `${upi.slice(0, 2)}***${upi.slice(atIdx)}`;
}

interface ParkingDocumentRow {
  id: string;
  tenant_id: string;
  parking_id: string;
  owner_id: string;
  doc_type: DocumentType;
  doc_label: string;
  file_ref: string;
  verification_status: DocumentVerificationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  notes: string | null;
  created_at: string;
}

function mapOwnerProfile(row: OwnerProfileRow): OwnerProfile {
  return {
    userId: row.user_id,
    tenantId: row.tenant_id,
    propertyType: row.property_type,
    kycStatus: row.kyc_status,
    payoutUpi: maskUpi(row.payout_upi),
    payoutAccountNote: row.payout_account_note ?? undefined,
    bankAccountLast4: row.bank_account_last4 ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapParkingDocument(row: ParkingDocumentRow): ParkingDocument {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    parkingId: row.parking_id,
    ownerId: row.owner_id,
    docType: row.doc_type,
    docLabel: row.doc_label,
    fileRef: row.file_ref,
    verificationStatus: row.verification_status,
    reviewedBy: row.reviewed_by ?? undefined,
    reviewedAt: row.reviewed_at ?? undefined,
    notes: row.notes ?? undefined,
    createdAt: row.created_at,
  };
}

export const ownerProfileRepository = {
  async findByUserId(
    db: DbExecutor,
    tenantId: string,
    userId: string
  ): Promise<OwnerProfile | null> {
    if (db.client === 'mongodb' && db.mongo) {
      const doc = await db.mongo.db
        .collection<OwnerProfile>('owner_profiles')
        .findOne({ tenantId, userId }, { projection: { _id: 0 }, session: db.mongo.session });
      return doc
        ? {
            ...doc,
            payoutUpi: maskUpi(doc.payoutUpi),
          }
        : null;
    }
    const row = await db.queryOne<OwnerProfileRow>(
      'SELECT * FROM owner_profiles WHERE tenant_id = ? AND user_id = ?',
      [tenantId, userId]
    );
    return row ? mapOwnerProfile(row) : null;
  },

  async upsert(
    db: DbExecutor,
    profile: Omit<OwnerProfile, 'createdAt' | 'updatedAt'> & { nowIso: string }
  ): Promise<OwnerProfile> {
    if (db.client === 'mongodb' && db.mongo) {
      const rawExisting = await db.mongo.db
        .collection<OwnerProfile>('owner_profiles')
        .findOne(
          { tenantId: profile.tenantId, userId: profile.userId },
          { projection: { _id: 0 }, session: db.mongo.session }
        );
      const doc: OwnerProfile = {
        userId: profile.userId,
        tenantId: profile.tenantId,
        propertyType: profile.propertyType,
        kycStatus: rawExisting?.kycStatus ?? profile.kycStatus,
        payoutUpi: profile.payoutUpi ?? rawExisting?.payoutUpi,
        payoutAccountNote: profile.payoutAccountNote ?? rawExisting?.payoutAccountNote,
        bankAccountLast4: profile.bankAccountLast4 ?? rawExisting?.bankAccountLast4,
        createdAt: rawExisting?.createdAt ?? profile.nowIso,
        updatedAt: profile.nowIso,
      };
      await db.mongo.db.collection<OwnerProfile>('owner_profiles').updateOne(
        { tenantId: profile.tenantId, userId: profile.userId },
        { $set: doc },
        { upsert: true, session: db.mongo.session }
      );
      return {
        ...doc,
        payoutUpi: maskUpi(doc.payoutUpi),
      };
    }

    const existing = await this.findByUserId(db, profile.tenantId, profile.userId);
    if (existing) {
      await db.execute(
        `UPDATE owner_profiles
         SET property_type = ?, payout_upi = COALESCE(?, payout_upi),
             payout_account_note = COALESCE(?, payout_account_note),
             bank_account_last4 = COALESCE(?, bank_account_last4),
             updated_at = ?
         WHERE tenant_id = ? AND user_id = ?`,
        [
          profile.propertyType,
          profile.payoutUpi ?? null,
          profile.payoutAccountNote ?? null,
          profile.bankAccountLast4 ?? null,
          profile.nowIso,
          profile.tenantId,
          profile.userId,
        ]
      );
    } else {
      await db.execute(
        `INSERT INTO owner_profiles (
          user_id, tenant_id, property_type, kyc_status, payout_upi, payout_account_note, bank_account_last4, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          profile.userId,
          profile.tenantId,
          profile.propertyType,
          profile.kycStatus,
          profile.payoutUpi ?? null,
          profile.payoutAccountNote ?? null,
          profile.bankAccountLast4 ?? null,
          profile.nowIso,
          profile.nowIso,
        ]
      );
    }
    const saved = await this.findByUserId(db, profile.tenantId, profile.userId);
    if (!saved) throw new Error('Failed to persist owner profile.');
    return saved;
  },

  async createDocument(db: DbExecutor, doc: ParkingDocument): Promise<ParkingDocument> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<ParkingDocument>('parking_documents')
        .insertOne({ ...doc }, { session: db.mongo.session });
      return doc;
    }

    await db.execute(
      `INSERT INTO parking_documents (
        id, tenant_id, parking_id, owner_id, doc_type, doc_label, file_ref,
        verification_status, reviewed_by, reviewed_at, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        doc.id,
        doc.tenantId,
        doc.parkingId,
        doc.ownerId,
        doc.docType,
        doc.docLabel,
        doc.fileRef,
        doc.verificationStatus,
        doc.reviewedBy ?? null,
        doc.reviewedAt ?? null,
        doc.notes ?? null,
        doc.createdAt,
      ]
    );
    return doc;
  },

  async listDocumentsByListing(
    db: DbExecutor,
    tenantId: string,
    parkingId: string
  ): Promise<ParkingDocument[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<ParkingDocument>('parking_documents')
        .find({ tenantId, parkingId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ createdAt: -1 })
        .toArray();
    }
    const rows = await db.query<ParkingDocumentRow>(
      'SELECT * FROM parking_documents WHERE tenant_id = ? AND parking_id = ? ORDER BY created_at DESC',
      [tenantId, parkingId]
    );
    return rows.map(mapParkingDocument);
  },

  async listAllDocuments(
    db: DbExecutor,
    tenantId: string,
    status?: DocumentVerificationStatus
  ): Promise<ParkingDocument[]> {
    if (db.client === 'mongodb' && db.mongo) {
      const filter: Record<string, unknown> = { tenantId };
      if (status) filter.verificationStatus = status;
      return db.mongo.db
        .collection<ParkingDocument>('parking_documents')
        .find(filter, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ createdAt: -1 })
        .toArray();
    }
    const params: string[] = [tenantId];
    let sql = 'SELECT * FROM parking_documents WHERE tenant_id = ?';
    if (status) {
      sql += ' AND verification_status = ?';
      params.push(status);
    }
    sql += ' ORDER BY created_at DESC';
    const rows = await db.query<ParkingDocumentRow>(sql, params);
    return rows.map(mapParkingDocument);
  },

  async findDocumentById(
    db: DbExecutor,
    tenantId: string,
    docId: string
  ): Promise<ParkingDocument | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<ParkingDocument>('parking_documents')
        .findOne({ tenantId, id: docId }, { projection: { _id: 0 }, session: db.mongo.session });
    }
    const row = await db.queryOne<ParkingDocumentRow>(
      'SELECT * FROM parking_documents WHERE tenant_id = ? AND id = ?',
      [tenantId, docId]
    );
    return row ? mapParkingDocument(row) : null;
  },

  async verifyDocument(
    db: DbExecutor,
    tenantId: string,
    docId: string,
    status: 'verified' | 'rejected',
    reviewerId: string,
    notes?: string
  ): Promise<ParkingDocument | null> {
    const nowIso = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db.collection<ParkingDocument>('parking_documents').updateOne(
        { tenantId, id: docId },
        {
          $set: {
            verificationStatus: status,
            reviewedBy: reviewerId,
            reviewedAt: nowIso,
            notes,
          },
        },
        { session: db.mongo.session }
      );
      return this.findDocumentById(db, tenantId, docId);
    }

    await db.execute(
      `UPDATE parking_documents
       SET verification_status = ?, reviewed_by = ?, reviewed_at = ?, notes = ?
       WHERE tenant_id = ? AND id = ?`,
      [status, reviewerId, nowIso, notes ?? null, tenantId, docId]
    );
    return this.findDocumentById(db, tenantId, docId);
  },

  async listPayoutsByOwner(
    db: DbExecutor,
    tenantId: string,
    ownerId: string
  ): Promise<OwnerPayout[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<OwnerPayout>('owner_payouts')
        .find({ tenantId, ownerId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ createdAt: -1 })
        .toArray();
    }
    const rows = await db.query<{
      id: string;
      tenant_id: string;
      owner_id: string;
      amount_inr: number;
      status: OwnerPayout['status'];
      reference_note: string | null;
      created_at: string;
      settled_at: string | null;
    }>(
      'SELECT * FROM owner_payouts WHERE tenant_id = ? AND owner_id = ? ORDER BY created_at DESC',
      [tenantId, ownerId]
    );
    return rows.map((r) => ({
      id: r.id,
      tenantId: r.tenant_id,
      ownerId: r.owner_id,
      amountInr: Number(r.amount_inr),
      status: r.status,
      referenceNote: r.reference_note ?? undefined,
      createdAt: r.created_at,
      settledAt: r.settled_at ?? undefined,
    }));
  },

  async listAllPayouts(db: DbExecutor, tenantId: string): Promise<OwnerPayout[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<OwnerPayout>('owner_payouts')
        .find({ tenantId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ createdAt: -1 })
        .toArray();
    }
    const rows = await db.query<{
      id: string;
      tenant_id: string;
      owner_id: string;
      amount_inr: number;
      status: OwnerPayout['status'];
      reference_note: string | null;
      created_at: string;
      settled_at: string | null;
    }>('SELECT * FROM owner_payouts WHERE tenant_id = ? ORDER BY created_at DESC', [tenantId]);
    return rows.map((r) => ({
      id: r.id,
      tenantId: r.tenant_id,
      ownerId: r.owner_id,
      amountInr: Number(r.amount_inr),
      status: r.status,
      referenceNote: r.reference_note ?? undefined,
      createdAt: r.created_at,
      settledAt: r.settled_at ?? undefined,
    }));
  },

  async createPayout(db: DbExecutor, payout: OwnerPayout): Promise<OwnerPayout> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<OwnerPayout>('owner_payouts')
        .insertOne({ ...payout }, { session: db.mongo.session });
      return payout;
    }
    await db.execute(
      `INSERT INTO owner_payouts (id, tenant_id, owner_id, amount_inr, status, reference_note, created_at, settled_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payout.id,
        payout.tenantId,
        payout.ownerId,
        payout.amountInr,
        payout.status,
        payout.referenceNote ?? null,
        payout.createdAt,
        payout.settledAt ?? null,
      ]
    );
    return payout;
  },

  async getPlatformSettings(db: DbExecutor, tenantId: string): Promise<PlatformSettings> {
    const defaults: PlatformSettings = {
      tenantId,
      commissionBps: 1000,
      taxBps: 0,
      bookingHoldMinutes: 15,
      cancellationFreeHours: 4,
      updatedAt: new Date().toISOString(),
    };
    if (db.client === 'mongodb' && db.mongo) {
      const doc = await db.mongo.db
        .collection<PlatformSettings>('platform_settings')
        .findOne({ tenantId }, { projection: { _id: 0 }, session: db.mongo.session });
      return doc ?? defaults;
    }
    const row = await db.queryOne<{
      tenant_id: string;
      commission_bps: number;
      tax_bps: number;
      booking_hold_minutes: number;
      cancellation_free_hours: number;
      updated_at: string;
    }>('SELECT * FROM platform_settings WHERE tenant_id = ?', [tenantId]);
    if (!row) return defaults;
    return {
      tenantId: row.tenant_id,
      commissionBps: Number(row.commission_bps),
      taxBps: Number(row.tax_bps),
      bookingHoldMinutes: Number(row.booking_hold_minutes),
      cancellationFreeHours: Number(row.cancellation_free_hours),
      updatedAt: row.updated_at,
    };
  },

  async upsertPlatformSettings(
    db: DbExecutor,
    tenantId: string,
    input: Omit<PlatformSettings, 'tenantId' | 'updatedAt'>
  ): Promise<PlatformSettings> {
    const updatedAt = new Date().toISOString();
    const record: PlatformSettings = {
      tenantId,
      commissionBps: input.commissionBps,
      taxBps: input.taxBps,
      bookingHoldMinutes: input.bookingHoldMinutes,
      cancellationFreeHours: input.cancellationFreeHours,
      updatedAt,
    };
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db.collection<PlatformSettings>('platform_settings').updateOne(
        { tenantId },
        { $set: record },
        { upsert: true, session: db.mongo.session }
      );
      return record;
    }
    const existing = await db.queryOne<{ tenant_id: string }>(
      'SELECT tenant_id FROM platform_settings WHERE tenant_id = ?',
      [tenantId]
    );
    if (existing) {
      await db.execute(
        `UPDATE platform_settings
         SET commission_bps = ?, tax_bps = ?, booking_hold_minutes = ?, cancellation_free_hours = ?, updated_at = ?
         WHERE tenant_id = ?`,
        [
          input.commissionBps,
          input.taxBps,
          input.bookingHoldMinutes,
          input.cancellationFreeHours,
          updatedAt,
          tenantId,
        ]
      );
    } else {
      await db.execute(
        `INSERT INTO platform_settings (tenant_id, commission_bps, tax_bps, booking_hold_minutes, cancellation_free_hours, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          tenantId,
          input.commissionBps,
          input.taxBps,
          input.bookingHoldMinutes,
          input.cancellationFreeHours,
          updatedAt,
        ]
      );
    }
    return record;
  },

  async getCommissionBps(db: DbExecutor, tenantId: string): Promise<number> {
    const settings = await this.getPlatformSettings(db, tenantId);
    return settings.commissionBps;
  },
};
