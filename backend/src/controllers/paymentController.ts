import { Request, Response } from 'express';
import { PaymentService } from '../services/paymentService.ts';
import { AppError } from '../utils/appError.ts';

export function createPaymentController(paymentService: PaymentService) {
  return {
    createOrder: async (req: Request, res: Response): Promise<void> => {
      const bookingId = typeof req.body?.bookingId === 'string' ? req.body.bookingId.trim() : '';
      if (!bookingId) {
        throw AppError.validation('bookingId is required.');
      }
      const data = await paymentService.createOrder(req.actor, bookingId);
      res.status(201).json({
        success: true,
        message:
          data.gatewayMode === 'razorpay'
            ? 'Payment order created.'
            : 'Sandbox payment order created (test mode).',
        data,
      });
    },

    verifyPayment: async (req: Request, res: Response): Promise<void> => {
      const bookingId = typeof req.body?.bookingId === 'string' ? req.body.bookingId.trim() : '';
      const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
      const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId.trim() : '';
      const signature = typeof req.body?.signature === 'string' ? req.body.signature.trim() : undefined;

      if (!bookingId || !orderId) {
        throw AppError.validation('bookingId and orderId are required.');
      }

      const result = await paymentService.verifyAndCapture(req.actor, {
        bookingId,
        orderId,
        paymentId,
        signature,
      });

      res.status(200).json({
        success: true,
        message: result.alreadyCaptured
          ? 'Payment was already captured.'
          : 'Payment verified and booking confirmed.',
        data: { payment: result.payment },
      });
    },

    listMine: async (req: Request, res: Response): Promise<void> => {
      const payments = await paymentService.listForVisitor(req.actor);
      res.status(200).json({ success: true, data: { payments } });
    },

    webhook: async (req: Request, res: Response): Promise<void> => {
      const signature = String(req.headers['x-razorpay-signature'] || '');
      const rawBody =
        typeof (req as Request & { rawBody?: string }).rawBody === 'string'
          ? (req as Request & { rawBody?: string }).rawBody!
          : JSON.stringify(req.body || {});
      const result = await paymentService.handleWebhook(
        rawBody,
        signature,
        (req.body || {}) as Record<string, unknown>
      );
      res.status(200).json({ success: true, data: result });
    },
  };
}
