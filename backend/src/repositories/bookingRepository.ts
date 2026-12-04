import { DbExecutor } from '../config/database.ts';
import { Actor, Booking, BookingStatus, ParkingSpace, User } from '../models/types.ts';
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
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<Booking>('bookings')
        .findOne({ tenantId, id }, { projection: { _id: 0 }, session: db.mongo.session });
    }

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
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<Booking>('bookings')
        .findOne(
          { tenantId, idempotencyKey },
          { projection: { _id: 0 }, session: db.mongo.session }
        );
    }

    const row = await db.queryOne<BookingRow>(
      'SELECT * FROM bookings WHERE tenant_id = ? AND idempotency_key = ?',
      [tenantId, idempotencyKey]
    );
    return row ? mapBookingRow(row) : null;
  },

  /**
   * Overlap check using half-open interval intersection:
   * startTime < reqEnd AND endTime > reqStart (adjacent slots allowed).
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
    if (db.client === 'mongodb' && db.mongo) {
      const filter: Record<string, unknown> = {
        tenantId,
        parkingId,
        date,
        startTime: { $lt: endTime },
        endTime: { $gt: startTime },
        status: { $in: statuses },
      };
      if (excludeBookingId) {
        filter.id = { $ne: excludeBookingId };
      }
      return db.mongo.db
        .collection<Booking>('bookings')
        .countDocuments(filter, { session: db.mongo.session });
    }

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
    if (db.client === 'mongodb' && db.mongo) {
      const doc: Booking = { ...booking, tenantId: actor.tenantId, visitorId: actor.id };
      await db.mongo.db
        .collection<Booking>('bookings')
        .insertOne({ ...doc }, { session: db.mongo.session });
      return doc;
    }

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
    if (db.client === 'mongodb' && db.mongo) {
      const bookings = await db.mongo.db
        .collection<Booking>('bookings')
        .find(
          { tenantId: actor.tenantId, visitorId: actor.id },
          { projection: { _id: 0 }, session: db.mongo.session }
        )
        .sort({ createdAt: -1 })
        .toArray();
      if (bookings.length === 0) return [];

      const spaceIds = [...new Set(bookings.map((b) => b.parkingId))];
      const spaces = await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .find(
          { tenantId: actor.tenantId, id: { $in: spaceIds } },
          { projection: { _id: 0 }, session: db.mongo.session }
        )
        .toArray();
      const spaceMap = new Map(spaces.map((s) => [s.id, s]));

      const ownerIds = [...new Set(spaces.map((s) => s.ownerId))];
      const owners = await db.mongo.db
        .collection<User>('users')
        .find(
          { tenantId: actor.tenantId, id: { $in: ownerIds } },
          { projection: { _id: 0, id: 1, name: 1, phone: 1 }, session: db.mongo.session }
        )
        .toArray();
      const ownerMap = new Map(owners.map((o) => [o.id, o]));

      return bookings.map((b) => {
        const space = spaceMap.get(b.parkingId);
        const owner = space ? ownerMap.get(space.ownerId) : undefined;
        return {
          ...b,
          listingTitle: space?.title || 'Parking space',
          listingArea: space?.area || '',
          hostName: b.status === 'accepted' ? owner?.name : undefined,
          hostPhone: b.status === 'accepted' ? owner?.phone : undefined,
        };
      });
    }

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
    if (db.client === 'mongodb' && db.mongo) {
      const spaces = await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .find(
          { tenantId: actor.tenantId, ownerId: actor.id },
          { projection: { _id: 0, id: 1, title: 1 }, session: db.mongo.session }
        )
        .toArray();
      if (spaces.length === 0) return [];
      const spaceMap = new Map(spaces.map((s) => [s.id, s.title]));

      const bookings = await db.mongo.db
        .collection<Booking>('bookings')
        .find(
          { tenantId: actor.tenantId, parkingId: { $in: spaces.map((s) => s.id) } },
          { projection: { _id: 0 }, session: db.mongo.session }
        )
        .sort({ createdAt: -1 })
        .toArray();
      if (bookings.length === 0) return [];

      const visitorIds = [...new Set(bookings.map((b) => b.visitorId))];
      const visitors = await db.mongo.db
        .collection<User>('users')
        .find(
          { tenantId: actor.tenantId, id: { $in: visitorIds } },
          { projection: { _id: 0, id: 1, name: 1, phone: 1 }, session: db.mongo.session }
        )
        .toArray();
      const visitorMap = new Map(visitors.map((v) => [v.id, v]));

      return bookings.map((b) => {
        const visitor = visitorMap.get(b.visitorId);
        return {
          ...b,
          listingTitle: spaceMap.get(b.parkingId) || 'Parking space',
          visitorName: visitor?.name || 'Visitor',
          visitorPhone: visitor?.phone || 'N/A',
        };
      });
    }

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
    if (db.client === 'mongodb' && db.mongo) {
      const setObj: Record<string, unknown> = { status, decidedAt: now };
      const unsetObj: Record<string, ''> = {};
      if (decisionReason !== undefined) setObj.decisionReason = decisionReason;
      else unsetObj.decisionReason = '';
      if (clearFlag) setObj.flaggedForAdminReview = false;

      await db.mongo.db.collection<Booking>('bookings').updateOne(
        { tenantId, id: bookingId },
        Object.keys(unsetObj).length > 0 ? { $set: setObj, $unset: unsetObj } : { $set: setObj },
        { session: db.mongo.session }
      );
      return this.findById(db, tenantId, bookingId);
    }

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
    if (db.client === 'mongodb' && db.mongo) {
      const bookings = await db.mongo.db
        .collection<Booking>('bookings')
        .find(
          { tenantId, parkingId: listingId, status: 'accepted' },
          { projection: { _id: 0, date: 1, endTime: 1 }, session: db.mongo.session }
        )
        .toArray();
      return bookings.some((r) => isFutureBookingEndIST(r.date, r.endTime));
    }

    const rows = await db.query<BookingRow>(
      "SELECT * FROM bookings WHERE tenant_id = ? AND parking_id = ? AND status = 'accepted'",
      [tenantId, listingId]
    );
    return rows.some((r) => isFutureBookingEndIST(r.booking_date, r.end_time));
  },

  async hasActiveFutureAcceptedForActor(db: DbExecutor, actor: Actor): Promise<boolean> {
    if (db.client === 'mongodb' && db.mongo) {
      if (actor.role === 'visitor') {
        const bookings = await db.mongo.db
          .collection<Booking>('bookings')
          .find(
            { tenantId: actor.tenantId, visitorId: actor.id, status: 'accepted' },
            { projection: { _id: 0, date: 1, endTime: 1 }, session: db.mongo.session }
          )
          .toArray();
        return bookings.some((r) => isFutureBookingEndIST(r.date, r.endTime));
      }
      if (actor.role === 'owner') {
        const spaces = await db.mongo.db
          .collection<ParkingSpace>('parking_spaces')
          .find(
            { tenantId: actor.tenantId, ownerId: actor.id },
            { projection: { _id: 0, id: 1 }, session: db.mongo.session }
          )
          .toArray();
        if (spaces.length === 0) return false;
        const bookings = await db.mongo.db
          .collection<Booking>('bookings')
          .find(
            {
              tenantId: actor.tenantId,
              parkingId: { $in: spaces.map((s) => s.id) },
              status: 'accepted',
            },
            { projection: { _id: 0, date: 1, endTime: 1 }, session: db.mongo.session }
          )
          .toArray();
        return bookings.some((r) => isFutureBookingEndIST(r.date, r.endTime));
      }
      return false;
    }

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
    if (db.client === 'mongodb' && db.mongo) {
      const rows = await db.mongo.db
        .collection<Booking>('bookings')
        .find(
          { tenantId, parkingId: listingId, status: 'accepted' },
          { projection: { _id: 0, id: 1, date: 1, endTime: 1 }, session: db.mongo.session }
        )
        .toArray();
      const ids = rows
        .filter((r) => isFutureBookingEndIST(r.date, r.endTime))
        .map((r) => r.id);
      if (ids.length > 0) {
        await db.mongo.db
          .collection<Booking>('bookings')
          .updateMany(
            { tenantId, id: { $in: ids } },
            { $set: { flaggedForAdminReview: true } },
            { session: db.mongo.session }
          );
      }
      return;
    }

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
    if (db.client === 'mongodb' && db.mongo) {
      const spaces = await db.mongo.db
        .collection<ParkingSpace>('parking_spaces')
        .find(
          { tenantId, ownerId: userId },
          { projection: { _id: 0, id: 1 }, session: db.mongo.session }
        )
        .toArray();
      const spaceIds = spaces.map((s) => s.id);
      const rows = await db.mongo.db
        .collection<Booking>('bookings')
        .find(
          {
            tenantId,
            status: 'accepted',
            $or: [{ visitorId: userId }, ...(spaceIds.length > 0 ? [{ parkingId: { $in: spaceIds } }] : [])],
          },
          { projection: { _id: 0, id: 1, date: 1, endTime: 1 }, session: db.mongo.session }
        )
        .toArray();
      const ids = rows
        .filter((r) => isFutureBookingEndIST(r.date, r.endTime))
        .map((r) => r.id);
      if (ids.length > 0) {
        await db.mongo.db
          .collection<Booking>('bookings')
          .updateMany(
            { tenantId, id: { $in: ids } },
            { $set: { flaggedForAdminReview: true } },
            { session: db.mongo.session }
          );
      }
      return;
    }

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
    let enriched: Array<Booking & { listingTitle: string; visitorName: string }>;

    if (db.client === 'mongodb' && db.mongo) {
      const bookings = await db.mongo.db
        .collection<Booking>('bookings')
        .find({ tenantId: actor.tenantId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ createdAt: -1 })
        .toArray();
      const [spaces, users] = await Promise.all([
        db.mongo.db
          .collection<ParkingSpace>('parking_spaces')
          .find(
            { tenantId: actor.tenantId },
            { projection: { _id: 0, id: 1, title: 1 }, session: db.mongo.session }
          )
          .toArray(),
        db.mongo.db
          .collection<User>('users')
          .find(
            { tenantId: actor.tenantId },
            { projection: { _id: 0, id: 1, name: 1 }, session: db.mongo.session }
          )
          .toArray(),
      ]);
      const spaceMap = new Map(spaces.map((s) => [s.id, s.title]));
      const userMap = new Map(users.map((u) => [u.id, u.name]));
      enriched = bookings.map((b) => ({
        ...b,
        listingTitle: spaceMap.get(b.parkingId) || 'Parking space',
        visitorName: userMap.get(b.visitorId) || 'Visitor',
      }));
    } else {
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
      enriched = rows.map((r) => ({
        ...mapBookingRow(r),
        listingTitle: r.listing_title,
        visitorName: r.visitor_name,
      }));
    }

    const q = (filters.q || '').trim().toLowerCase();
    const statusFilter = filters.status || 'all';

    return enriched.filter((b) => {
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
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<Booking>('bookings')
        .find(
          { tenantId, status: 'pending', createdAt: { $lt: cutoffIso } },
          { projection: { _id: 0 }, session: db.mongo.session }
        )
        .toArray();
    }

    const rows = await db.query<BookingRow>(
      "SELECT * FROM bookings WHERE tenant_id = ? AND status = 'pending' AND created_at < ?",
      [tenantId, cutoffIso]
    );
    return rows.map(mapBookingRow);
  },
};
