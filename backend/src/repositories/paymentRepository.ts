import { DbExecutor } from '../config/database.ts';
import { PaymentRecord } from '../models/types.ts';

interface PaymentRow {
  id: string;
  tenant_id: string;
  booking_id: string;
  visitor_id: string;
  provider: PaymentRecord['provider'];
  provider_order_id: string;
  provider_payment_id: string | null;
  base_amount_inr: number;
  commission_inr: number;
  tax_inr: number;
  total_amount_inr: number;
  currency: string;
  status: PaymentRecord['status'];
  created_at: string;
  updated_at: string;
}

function mapPaymentRow(row: PaymentRow): PaymentRecord {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    bookingId: row.booking_id,
    visitorId: row.visitor_id,
    provider: row.provider,
    providerOrderId: row.provider_order_id,
    providerPaymentId: row.provider_payment_id ?? undefined,
    baseAmountInr: Number(row.base_amount_inr),
    commissionInr: Number(row.commission_inr),
    taxInr: Number(row.tax_inr),
    totalAmountInr: Number(row.total_amount_inr),
    currency: row.currency,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const paymentRepository = {
  async create(db: DbExecutor, payment: PaymentRecord): Promise<PaymentRecord> {
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db
        .collection<PaymentRecord>('payments')
        .insertOne({ ...payment }, { session: db.mongo.session });
      return payment;
    }

    await db.execute(
      `INSERT INTO payments (
        id, tenant_id, booking_id, visitor_id, provider, provider_order_id,
        provider_payment_id, base_amount_inr, commission_inr, tax_inr,
        total_amount_inr, currency, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payment.id,
        payment.tenantId,
        payment.bookingId,
        payment.visitorId,
        payment.provider,
        payment.providerOrderId,
        payment.providerPaymentId ?? null,
        payment.baseAmountInr,
        payment.commissionInr,
        payment.taxInr,
        payment.totalAmountInr,
        payment.currency,
        payment.status,
        payment.createdAt,
        payment.updatedAt,
      ]
    );
    return payment;
  },

  async findByOrderId(
    db: DbExecutor,
    tenantId: string,
    providerOrderId: string
  ): Promise<PaymentRecord | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<PaymentRecord>('payments')
        .findOne(
          { tenantId, providerOrderId },
          { projection: { _id: 0 }, session: db.mongo.session }
        );
    }
    const row = await db.queryOne<PaymentRow>(
      'SELECT * FROM payments WHERE tenant_id = ? AND provider_order_id = ?',
      [tenantId, providerOrderId]
    );
    return row ? mapPaymentRow(row) : null;
  },

  async findLatestByBookingId(
    db: DbExecutor,
    tenantId: string,
    bookingId: string
  ): Promise<PaymentRecord | null> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<PaymentRecord>('payments')
        .findOne(
          { tenantId, bookingId },
          { projection: { _id: 0 }, sort: { createdAt: -1 }, session: db.mongo.session }
        );
    }
    const row = await db.queryOne<PaymentRow>(
      'SELECT * FROM payments WHERE tenant_id = ? AND booking_id = ? ORDER BY created_at DESC LIMIT 1',
      [tenantId, bookingId]
    );
    return row ? mapPaymentRow(row) : null;
  },

  async listByVisitor(
    db: DbExecutor,
    tenantId: string,
    visitorId: string
  ): Promise<PaymentRecord[]> {
    if (db.client === 'mongodb' && db.mongo) {
      return db.mongo.db
        .collection<PaymentRecord>('payments')
        .find({ tenantId, visitorId }, { projection: { _id: 0 }, session: db.mongo.session })
        .sort({ createdAt: -1 })
        .toArray();
    }
    const rows = await db.query<PaymentRow>(
      'SELECT * FROM payments WHERE tenant_id = ? AND visitor_id = ? ORDER BY created_at DESC',
      [tenantId, visitorId]
    );
    return rows.map(mapPaymentRow);
  },

  async markCaptured(
    db: DbExecutor,
    tenantId: string,
    paymentId: string,
    providerPaymentId: string
  ): Promise<PaymentRecord | null> {
    const updatedAt = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db.collection<PaymentRecord>('payments').updateOne(
        { tenantId, id: paymentId },
        { $set: { status: 'captured', providerPaymentId, updatedAt } },
        { session: db.mongo.session }
      );
      return db.mongo.db
        .collection<PaymentRecord>('payments')
        .findOne({ tenantId, id: paymentId }, { projection: { _id: 0 }, session: db.mongo.session });
    }
    await db.execute(
      `UPDATE payments SET status = 'captured', provider_payment_id = ?, updated_at = ?
       WHERE tenant_id = ? AND id = ?`,
      [providerPaymentId, updatedAt, tenantId, paymentId]
    );
    const row = await db.queryOne<PaymentRow>(
      'SELECT * FROM payments WHERE tenant_id = ? AND id = ?',
      [tenantId, paymentId]
    );
    return row ? mapPaymentRow(row) : null;
  },

  async markRefundedByBooking(
    db: DbExecutor,
    tenantId: string,
    bookingId: string
  ): Promise<void> {
    const updatedAt = new Date().toISOString();
    if (db.client === 'mongodb' && db.mongo) {
      await db.mongo.db.collection<PaymentRecord>('payments').updateMany(
        { tenantId, bookingId, status: 'captured' },
        { $set: { status: 'refunded', updatedAt } },
        { session: db.mongo.session }
      );
      return;
    }
    await db.execute(
      `UPDATE payments SET status = 'refunded', updated_at = ?
       WHERE tenant_id = ? AND booking_id = ? AND status = 'captured'`,
      [updatedAt, tenantId, bookingId]
    );
  },
};
