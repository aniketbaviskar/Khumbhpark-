import { DbExecutor } from '../config/database.ts';
import { Actor, Booking, BookingStatus } from '../models/types.ts';
import { isFutureBookingEndIST } from '../utils/time.ts';

interface BookingRow {
  id: string;
  tenant_id: string;
  reference_code: string;
  parking_id: string;
  visitor_id: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  vehicle_number: string;
  status: BookingStatus;
  estimated_amount_inr: number;
  decision_reason: string | null;
  flagged_for_admin_review: number | boolean;
  idempotency_key: string;
  created_at: string;
  decided_at: string | null;
}

function mapBookingRow(row: BookingRow): Booking {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    referenceCode: row.reference_code,
    parkingId: row.parking_id,
    visitorId: row.visitor_id,
    date: row.booking_date,
    startTime: row.start_time,
    endTime: row.end_time,
    vehicleNumber: row.vehicle_number,
    status: row.status,
    estimatedAmountInr: Number(row.estimated_amount_inr),
    decisionReason: row.decision_reason ?? undefined,
    flaggedForAdminReview: Boolean(row.flagged_for_admin_review),
    idempotencyKey: row.idempotency_key,
    createdAt: row.created_at,
    decidedAt: row.decided_at ?? undefined,
  };
}

export interface VisitorBookingView extends Booking {
  listingTitle: string;
  listingArea: string;
  hostName?: string;
  hostPhone?: string;
}

export interface OwnerBookingView extends Booking {
  listingTitle: string;
  visitorName: string;
  visitorPhone: string;
}

export const bookingRepository = {
  async findById(
    db: DbExecutor,
    tenantId: string,
    id: string,
    forUpdate = false
  ): Promise<Booking | null> {
    const suffix = forUpdate ? db.forUpdateSuffix() : '';
    const row = await db.queryOne<BookingRow>(
      `SELECT * FROM bookings WHERE tenant_id = ? AND id = ?${suffix}`,
      [tenantId, id]
    );
    return row ? mapBookingRow(row) : null;
  },

  async findByIdempotencyKey(
    db: DbExecutor,
    tenantId: string,
    idempotencyKey: string
  ): Promise<Booking | null> {
    const row = await db.queryOne<BookingRow>(
      'SELECT * FROM bookings WHERE tenant_id = ? AND idempotency_key = ?',
      [tenantId, idempotencyKey]
    );
    return row ? mapBookingRow(row) : null;
  },

  /**
   * Overlap check using SQL half-open interval intersection:
   * start_time < reqEnd AND end_time > reqStart (adjacent slots allowed).
   */
  async countOverlapping(
    db: DbExecutor,
    tenantId: string,
    parkingId: string,
    date: string,
    startTime: string,
    endTime: string,
    statuses: BookingStatus[],
    excludeBookingId?: string
  ): Promise<number> {
    const placeholders = statuses.map(() => '?').join(',');
    const params: (string | number)[] = [
      tenantId,
      parkingId,
      date,
      endTime,
      startTime,
      ...statuses,
    ];
    let sql = `SELECT COUNT(*) AS cnt FROM bookings
               WHERE tenant_id = ?
                 AND parking_id = ?
                 AND booking_date = ?
                 AND start_time < ?
                 AND end_time > ?
                 AND status IN (${placeholders})`;
    if (excludeBookingId) {
      sql += ' AND id != ?';
      params.push(excludeBookingId);
    }
    const row = await db.queryOne<{ cnt: number }>(sql, params);
    return Number(row?.cnt ?? 0);
  },

  async create(db: DbExecutor, actor: Actor, booking: Booking): Promise<Booking> {
    await db.execute(
      `INSERT INTO bookings (
        id, tenant_id, reference_code, parking_id, visitor_id, booking_date,
        start_time, end_time, vehicle_number, status, estimated_amount_inr,
        decision_reason, flagged_for_admin_review, idempotency_key, created_at, decided_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        booking.id,
        actor.tenantId,
        booking.referenceCode,
        booking.parkingId,
        actor.id,
        booking.date,
        booking.startTime,
        booking.endTime,
        booking.vehicleNumber,
        booking.status,
        booking.estimatedAmountInr,
        booking.decisionReason ?? null,
        booking.flaggedForAdminReview ? 1 : 0,
        booking.idempotencyKey,
        booking.createdAt,
        booking.decidedAt ?? null,
      ]
    );
    return booking;
  },

  async listByVisitor(db: DbExecutor, actor: Actor): Promise<VisitorBookingView[]> {
    const rows = await db.query<
      BookingRow & {
        listing_title: string;
        listing_area: string;
        owner_name: string;
        owner_phone: string;
      }
    >(
      `SELECT b.*, p.title AS listing_title, p.area AS listing_area,
              u.name AS owner_name, u.phone AS owner_phone
       FROM bookings b
       INNER JOIN parking_spaces p ON p.id = b.parking_id
       INNER JOIN users u ON u.id = p.owner_id
       WHERE b.tenant_id = ? AND b.visitor_id = ?
       ORDER BY b.created_at DESC`,
      [actor.tenantId, actor.id]
    );

    // FR-BOOK-08 / NFR-14: Host phone revealed ONLY after booking is accepted
    return rows.map((row) => ({
      ...mapBookingRow(row),
      listingTitle: row.listing_title,
      listingArea: row.listing_area,
      hostName: row.status === 'accepted' ? row.owner_name : undefined,
      hostPhone: row.status === 'accepted' ? row.owner_phone : undefined,
    }));
  },

  async listForOwner(db: DbExecutor, actor: Actor): Promise<OwnerBookingView[]> {
    const rows = await db.query<
      BookingRow & {
        listing_title: string;
        visitor_name: string;
        visitor_phone: string;
      }
    >(
      `SELECT b.*, p.title AS listing_title,
              u.name AS visitor_name, u.phone AS visitor_phone
       FROM bookings b
       INNER JOIN parking_spaces p ON p.id = b.parking_id
       INNER JOIN users u ON u.id = b.visitor_id
       WHERE b.tenant_id = ? AND p.owner_id = ?
       ORDER BY b.created_at DESC`,
      [actor.tenantId, actor.id]
    );

    return rows.map((row) => ({
      ...mapBookingRow(row),
      listingTitle: row.listing_title,
      visitorName: row.visitor_name,
      visitorPhone: row.visitor_phone,
    }));
  },

  async updateStatus(
    db: DbExecutor,
    tenantId: string,
    bookingId: string,
    status: BookingStatus,
    decisionReason?: string,
    clearFlag = false
  ): Promise<Booking | null> {
    const now = new Date().toISOString();
    if (clearFlag) {
      await db.execute(
        `UPDATE bookings
         SET status = ?, decision_reason = ?, flagged_for_admin_review = 0, decided_at = ?
         WHERE tenant_id = ? AND id = ?`,
        [status, decisionReason ?? null, now, tenantId, bookingId]
      );
    } else {
      await db.execute(
        `UPDATE bookings
         SET status = ?, decision_reason = ?, decided_at = ?
         WHERE tenant_id = ? AND id = ?`,
        [status, decisionReason ?? null, now, tenantId, bookingId]
      );
    }
    return this.findById(db, tenantId, bookingId);
  },

  async hasActiveFutureAcceptedForListing(
    db: DbExecutor,
    tenantId: string,
    listingId: string
  ): Promise<boolean> {
    const rows = await db.query<BookingRow>(
      "SELECT * FROM bookings WHERE tenant_id = ? AND parking_id = ? AND status = 'accepted'",
      [tenantId, listingId]
    );
    return rows.some((r) => isFutureBookingEndIST(r.booking_date, r.end_time));
  },

  async hasActiveFutureAcceptedForActor(db: DbExecutor, actor: Actor): Promise<boolean> {
    if (actor.role === 'visitor') {
      const rows = await db.query<BookingRow>(
        "SELECT * FROM bookings WHERE tenant_id = ? AND visitor_id = ? AND status = 'accepted'",
        [actor.tenantId, actor.id]
      );
      return rows.some((r) => isFutureBookingEndIST(r.booking_date, r.end_time));
    }
    if (actor.role === 'owner') {
      const rows = await db.query<BookingRow>(
        `SELECT b.* FROM bookings b
         INNER JOIN parking_spaces p ON p.id = b.parking_id
         WHERE b.tenant_id = ? AND p.owner_id = ? AND b.status = 'accepted'`,
        [actor.tenantId, actor.id]
      );
      return rows.some((r) => isFutureBookingEndIST(r.booking_date, r.end_time));
    }
    return false;
  },

  async flagAcceptedFutureForListing(
    db: DbExecutor,
    tenantId: string,
    listingId: string
  ): Promise<void> {
    const rows = await db.query<BookingRow>(
      "SELECT * FROM bookings WHERE tenant_id = ? AND parking_id = ? AND status = 'accepted'",
      [tenantId, listingId]
    );
    for (const r of rows) {
      if (isFutureBookingEndIST(r.booking_date, r.end_time)) {
        await db.execute('UPDATE bookings SET flagged_for_admin_review = 1 WHERE id = ?', [r.id]);
      }
    }
  },

  async flagAcceptedFutureForUser(
    db: DbExecutor,
    tenantId: string,
    userId: string
  ): Promise<void> {
    const rows = await db.query<BookingRow>(
      `SELECT b.* FROM bookings b
       INNER JOIN parking_spaces p ON p.id = b.parking_id
       WHERE b.tenant_id = ? AND b.status = 'accepted'
         AND (b.visitor_id = ? OR p.owner_id = ?)`,
      [tenantId, userId, userId]
    );
    for (const r of rows) {
      if (isFutureBookingEndIST(r.booking_date, r.end_time)) {
        await db.execute('UPDATE bookings SET flagged_for_admin_review = 1 WHERE id = ?', [r.id]);
      }
    }
  },

  async listForAdmin(
    db: DbExecutor,
    actor: Actor,
    filters: { q?: string; status?: string }
  ): Promise<Array<Booking & { listingTitle: string; visitorName: string }>> {
    const rows = await db.query<
      BookingRow & { listing_title: string; visitor_name: string }
    >(
      `SELECT b.*, p.title AS listing_title, u.name AS visitor_name
       FROM bookings b
       INNER JOIN parking_spaces p ON p.id = b.parking_id
       INNER JOIN users u ON u.id = b.visitor_id
       WHERE b.tenant_id = ?
       ORDER BY b.created_at DESC`,
      [actor.tenantId]
    );
    const q = (filters.q || '').trim().toLowerCase();
    const statusFilter = filters.status || 'all';

    return rows
      .map((r) => ({
        ...mapBookingRow(r),
        listingTitle: r.listing_title,
        visitorName: r.visitor_name,
      }))
      .filter((b) => {
        const matchText =
          !q ||
          b.referenceCode.toLowerCase().includes(q) ||
          b.listingTitle.toLowerCase().includes(q) ||
          b.vehicleNumber.toLowerCase().includes(q);
        const matchStatus =
          statusFilter === 'all' ||
          (statusFilter === 'flagged' ? Boolean(b.flaggedForAdminReview) : b.status === statusFilter);
        return matchText && matchStatus;
      });
  },

  async findStalePending(
    db: DbExecutor,
    tenantId: string,
    cutoffIso: string
  ): Promise<Booking[]> {
    const rows = await db.query<BookingRow>(
      "SELECT * FROM bookings WHERE tenant_id = ? AND status = 'pending' AND created_at < ?",
      [tenantId, cutoffIso]
    );
    return rows.map(mapBookingRow);
  },
};
