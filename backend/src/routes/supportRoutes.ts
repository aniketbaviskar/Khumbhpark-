import { Router } from 'express';
import { createSupportController } from '../controllers/supportController.ts';
import { requireRole } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createSupportRoutes(controller: ReturnType<typeof createSupportController>): Router {
  const router = Router();

  router.post('/support/messages', asyncHandler(controller.submitSupportMessage));
  router.get('/listings/:id/reviews', asyncHandler(controller.listParkingReviews));
  router.post('/bookings/:id/review', requireRole('visitor'), asyncHandler(controller.createBookingReview));

  return router;
}
