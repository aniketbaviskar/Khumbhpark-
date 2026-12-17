import { DbExecutor } from '../config/database.ts';
import { ParkingReview } from '../models/types.ts';

interface ReviewRow {
  id: string;
  tenant_id: string;
  parking_id: string;
  booking_id: string;
  visitor_id: string;
  visitor_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

function mapReviewRow(row: ReviewRow): ParkingReview {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    parkingId: row.parking_id,
    bookingId: row.booking_id,
    visitorId: row.visitor_id,
    visitorName: row.visitor_name,
    rating: Number(row.rating),
    comment: row.comment,
    createdAt: row.created_at,
  };
}

export const reviewRepository = {
  async findByBookingId(
    db: DbExecutor,
    tenantId: string,
    bookingId: string
  ): Promise<ParkingReview | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<ParkingReview>('reviews')
        .findOne({ tenantId, bookingId }, { projection: { _id: 0 }, session: db.mongo.session });
    }
    const row = await db.queryOne<ReviewRow>(
      'SELECT * FROM reviews WHERE tenant_id = ? AND booking_id = ?',
      [tenantId, bookingId]
    );
    return row ? mapReviewRow(row) : null;
  },

  async create(db: DbExecutor, review: ParkingReview): Promise<ParkingReview> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<ParkingReview>('reviews')
        .insertOne({ ...review }, { session: db.mongo.session });
      return review;
    }
    await db.execute(
      `INSERT INTO reviews (
        id, tenant_id, parking_id, booking_id, visitor_id, visitor_name, rating, comment, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        review.id,
        review.tenantId,
        review.parkingId,
        review.bookingId,
        review.visitorId,
        review.visitorName,
        review.rating,
        review.comment,
        review.createdAt,
      ]
    );
    return review;
  },

  async listByParking(
    db: DbExecutor,
    tenantId: string,
    parkingId: string
  ): Promise<ParkingReview[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<ParkingReview>('reviews')
        .find({ tenantId, parkingId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ createdAt: -1 })
        .toArray();
    }
    const rows = await db.query<ReviewRow>(
      'SELECT * FROM reviews WHERE tenant_id = ? AND parking_id = ? ORDER BY created_at DESC',
      [tenantId, parkingId]
    );
    return rows.map(mapReviewRow);
  },

  async getStatsByParkingIds(
    db: DbExecutor,
    tenantId: string,
    parkingIds: string[]
  ): Promise<Map<string, { averageRating: number; reviewCount: number }>> {
    const stats = new Map<string, { averageRating: number; reviewCount: number }>();
    if (parkingIds.length === 0) return stats;

    if (db.client === 'mongodb' && db.mongo) {
      const agg = await db.mongo.db
        .collection<ParkingReview>('reviews')
        .aggregate<{ _id: string; avgRating: number; count: number }>([
          { $match: { tenantId, parkingId: { $in: parkingIds } } },
          { $group: { _id: '$parkingId', avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
        ])
        .toArray();
      for (const row of agg) {
        stats.set(row._id, {
          averageRating: Number(row.avgRating.toFixed(1)),
          reviewCount: Number(row.count),
        });
      }
      return stats;
    }

    const placeholders = parkingIds.map(() => '?').join(',');
    const rows = await db.query<{
      parking_id: string;
      avg_rating: number;
      cnt: number;
    }>(
      `SELECT parking_id, AVG(rating) AS avg_rating, COUNT(*) AS cnt
       FROM reviews
       WHERE tenant_id = ? AND parking_id IN (${placeholders})
       GROUP BY parking_id`,
      [tenantId, ...parkingIds]
    );
    for (const row of rows) {
      stats.set(row.parking_id, {
        averageRating: Number(Number(row.avg_rating).toFixed(1)),
        reviewCount: Number(row.cnt),
      });
    }
    return stats;
  },
};
