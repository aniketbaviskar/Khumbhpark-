import { DbExecutor } from '../config/database.ts';

export type MediaAssetStatus = 'authorized' | 'attached' | 'orphaned' | 'deleted';

export interface MediaAssetRecord {
  id: string;
  tenantId: string;
  ownerId: string;
  listingId?: string | null;
  publicId: string;
  folder: string;
  expectedFormat: 'jpg' | 'png';
  maxSizeBytes: number;
  status: MediaAssetStatus;
  expiresAt: string;
  attachmentExpiresAt?: string | null;
  attachedAt?: string | null;
  orphanedAt?: string | null;
  createdAt: string;
}

interface MediaAssetRow {
  id: string;
  tenant_id: string;
  owner_id: string;
  listing_id: string | null;
  public_id: string;
  folder: string;
  expected_format: 'jpg' | 'png';
  max_size_bytes: number;
  status: MediaAssetStatus;
  expires_at: string;
  attachment_expires_at: string | null;
  attached_at: string | null;
  orphaned_at: string | null;
  created_at: string;
}

function mapRow(row: MediaAssetRow): MediaAssetRecord {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    ownerId: row.owner_id,
    listingId: row.listing_id,
    publicId: row.public_id,
    folder: row.folder,
    expectedFormat: row.expected_format,
    maxSizeBytes: Number(row.max_size_bytes),
    status: row.status,
    expiresAt: row.expires_at,
    attachmentExpiresAt: row.attachment_expires_at,
    attachedAt: row.attached_at,
    orphanedAt: row.orphaned_at,
    createdAt: row.created_at,
  };
}

export const mediaRepository = {
  async createAuthorization(db: DbExecutor, record: MediaAssetRecord): Promise<void> {
    if (db.client === 'mongodb' && db.mongo) {
      const mdb = db.mongo.db;
      await mdb.collection('media_assets').insertOne(
        { ...record },
        { session: db.mongo.session }
      );
      return;
    }

    await db.execute(
      `INSERT INTO media_assets (
        id, tenant_id, owner_id, listing_id, public_id, folder,
        expected_format, max_size_bytes, status, expires_at,
        attachment_expires_at, attached_at, orphaned_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.tenantId,
        record.ownerId,
        record.listingId ?? null,
        record.publicId,
        record.folder,
        record.expectedFormat,
        record.maxSizeBytes,
        record.status,
        record.expiresAt,
        record.attachmentExpiresAt ?? null,
        record.attachedAt ?? null,
        record.orphanedAt ?? null,
        record.createdAt,
      ]
    );
  },

  async findByPublicId(
    db: DbExecutor,
    tenantId: string,
    publicId: string
  ): Promise<MediaAssetRecord | null> {
    if (db.client === 'mongodb' && db.mongo) {
      const mdb = db.mongo.db;
      const doc = await mdb
        .collection('media_assets')
        .findOne(
          { tenantId, publicId },
          { projection: { _id: 0 }, session: db.mongo.session }
        );
      return (doc as unknown as MediaAssetRecord) ?? null;
    }

    const row = await db.queryOne<MediaAssetRow>(
      `SELECT * FROM media_assets WHERE tenant_id = ? AND public_id = ? LIMIT 1`,
      [tenantId, publicId]
    );
    return row ? mapRow(row) : null;
  },

  /**
   * Atomically transitions an authorized (unexpired) asset to attached, or
   * confirms idempotent re-attachment to the exact same listingId.
   * Returns true iff exactly 1 row/document matched and was updated.
   */
  async attachAtomically(
    db: DbExecutor,
    params: {
      tenantId: string;
      publicId: string;
      ownerId: string;
      listingId: string;
      attachedAt: string;
      nowIso: string;
    }
  ): Promise<boolean> {
    if (db.client === 'mongodb' && db.mongo) {
      const mdb = db.mongo.db;
      const res = await mdb.collection('media_assets').updateOne(
        {
          tenantId: params.tenantId,
          publicId: params.publicId,
          ownerId: params.ownerId,
          $or: [
            {
              status: 'authorized',
              $or: [
                { attachmentExpiresAt: { $gte: params.nowIso } },
                { attachmentExpiresAt: null, expiresAt: { $gte: params.nowIso } },
                { attachmentExpiresAt: { $exists: false }, expiresAt: { $gte: params.nowIso } },
              ],
            },
            {
              status: 'attached',
              listingId: params.listingId,
            },
          ],
        },
        {
          $set: {
            status: 'attached',
            listingId: params.listingId,
            attachedAt: params.attachedAt,
            orphanedAt: null,
          },
        },
        { session: db.mongo.session }
      );
      return res.matchedCount === 1;
    }

    const res = await db.execute(
      `UPDATE media_assets
       SET status = 'attached', listing_id = ?, attached_at = ?, orphaned_at = NULL
       WHERE tenant_id = ? AND public_id = ? AND owner_id = ?
         AND (
           (status = 'authorized' AND COALESCE(attachment_expires_at, expires_at) >= ?)
           OR (status = 'attached' AND listing_id = ?)
         )`,
      [
        params.listingId,
        params.attachedAt,
        params.tenantId,
        params.publicId,
        params.ownerId,
        params.nowIso,
        params.listingId,
      ]
    );
    return res.changes === 1;
  },

  async markOrphaned(
    db: DbExecutor,
    params: {
      tenantId: string;
      publicId: string;
      ownerId: string;
      listingId: string;
      orphanedAt: string;
    }
  ): Promise<boolean> {
    if (db.client === 'mongodb' && db.mongo) {
      const mdb = db.mongo.db;
      const res = await mdb.collection('media_assets').updateOne(
        {
          tenantId: params.tenantId,
          publicId: params.publicId,
          ownerId: params.ownerId,
          status: 'attached',
          listingId: params.listingId,
        },
        { $set: { status: 'orphaned', orphanedAt: params.orphanedAt } },
        { session: db.mongo.session }
      );
      return res.matchedCount === 1;
    }

    const res = await db.execute(
      `UPDATE media_assets
       SET status = 'orphaned', orphaned_at = ?
       WHERE tenant_id = ? AND public_id = ? AND owner_id = ? AND status = 'attached' AND listing_id = ?`,
      [params.orphanedAt, params.tenantId, params.publicId, params.ownerId, params.listingId]
    );
    return res.changes === 1;
  },

  async listAbandonedCandidates(
    db: DbExecutor,
    tenantId: string,
    cutoffIso: string,
    limit = 100
  ): Promise<MediaAssetRecord[]> {
    if (db.client === 'mongodb' && db.mongo) {
      const mdb = db.mongo.db;
      const docs = await mdb
        .collection('media_assets')
        .find(
          {
            tenantId,
            $or: [
              { status: 'authorized', createdAt: { $lt: cutoffIso } },
              {
                status: 'orphaned',
                $or: [
                  { orphanedAt: { $lt: cutoffIso } },
                  { orphanedAt: null, createdAt: { $lt: cutoffIso } },
                ],
              },
            ],
          },
          { projection: { _id: 0 }, sort: { createdAt: 1 }, limit }
        )
        .toArray();
      return docs as unknown as MediaAssetRecord[];
    }

    const rows = await db.query<MediaAssetRow>(
      `SELECT * FROM media_assets
       WHERE tenant_id = ?
         AND (
           (status = 'authorized' AND created_at < ?)
           OR (status = 'orphaned' AND COALESCE(orphaned_at, created_at) < ?)
         )
       ORDER BY created_at ASC
       LIMIT ?`,
      [tenantId, cutoffIso, cutoffIso, limit]
    );
    return rows.map(mapRow);
  },

  async isPublicIdReferencedInListings(
    db: DbExecutor,
    tenantId: string,
    publicId: string
  ): Promise<boolean> {
    if (db.client === 'mongodb' && db.mongo) {
      const mdb = db.mongo.db;
      const doc = await mdb.collection('parking_spaces').findOne(
        { tenantId, status: { $ne: 'removed' }, 'photos.publicId': publicId },
        { projection: { id: 1 }, session: db.mongo.session }
      );
      return Boolean(doc);
    }

    const row = await db.queryOne<{ id: string }>(
      `SELECT id FROM parking_spaces
       WHERE tenant_id = ? AND status != 'removed' AND photos_json LIKE ?
       LIMIT 1`,
      [tenantId, `%${publicId}%`]
    );
    return Boolean(row);
  },

  async markDeleted(db: DbExecutor, tenantId: string, publicId: string): Promise<boolean> {
    if (db.client === 'mongodb' && db.mongo) {
      const mdb = db.mongo.db;
      const res = await mdb.collection('media_assets').updateOne(
        { tenantId, publicId, status: { $in: ['authorized', 'orphaned'] } },
        { $set: { status: 'deleted' } },
        { session: db.mongo.session }
      );
      return res.matchedCount === 1;
    }

    const res = await db.execute(
      `UPDATE media_assets
       SET status = 'deleted'
       WHERE tenant_id = ? AND public_id = ? AND status IN ('authorized', 'orphaned')`,
      [tenantId, publicId]
    );
    return res.changes === 1;
  },
};
