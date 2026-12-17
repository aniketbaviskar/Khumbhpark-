import { Router } from 'express';
import { createPaymentController } from '../controllers/paymentController.ts';
import { requireRole } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createPaymentRoutes(controller: ReturnType<typeof createPaymentController>): Router {
  const router = Router();

  router.post('/payments/orders', requireRole('visitor'), asyncHandler(controller.createOrder));
  router.post('/payments/verify', requireRole('visitor'), asyncHandler(controller.verifyPayment));
  router.get('/payments/me', requireRole('visitor'), asyncHandler(controller.listMine));
  router.post('/payments/webhook', asyncHandler(controller.webhook));

  return router;
}
