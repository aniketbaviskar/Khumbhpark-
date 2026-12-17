import { Router } from 'express';
import { createBookingController } from '../controllers/bookingController.ts';
import { requireRole } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createBookingRoutes(
  controller: ReturnType<typeof createBookingController>
): Router {
  const router = Router();

  // Visitor booking endpoints
  router.post('/bookings/quote', asyncHandler(controller.quote));
  router.post('/bookings', requireRole('visitor'), asyncHandler(controller.create));
  router.get('/bookings/me', requireRole('visitor'), asyncHandler(controller.listMine));
  router.post('/bookings/:id/cancel', requireRole('visitor'), asyncHandler(controller.cancel));
  router.post('/bookings/:id/extend', requireRole('visitor'), asyncHandler(controller.extend));

  // Owner booking decision endpoints
  router.get('/owner/bookings', requireRole('owner'), asyncHandler(controller.listForOwner));
  router.post(
    '/owner/bookings/:id/decision',
    requireRole('owner'),
    asyncHandler(controller.decide)
  );
  router.post(
    '/owner/bookings/:id/check-in',
    requireRole('owner'),
    asyncHandler(controller.checkIn)
  );
  router.post(
    '/owner/bookings/:id/check-out',
    requireRole('owner'),
    asyncHandler(controller.checkOut)
  );

  return router;
}
