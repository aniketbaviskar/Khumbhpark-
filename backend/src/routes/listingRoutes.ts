import { Router } from 'express';
import { createListingController } from '../controllers/listingController.ts';
import { requireRole } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createListingRoutes(
  controller: ReturnType<typeof createListingController>
): Router {
  const router = Router();

  router.use('/owner/listings', requireRole('owner'));
  router.get('/owner/listings', asyncHandler(controller.listOwned));
  router.post('/owner/listings', asyncHandler(controller.create));
  router.put('/owner/listings/:id', asyncHandler(controller.update));
  router.patch('/owner/listings/:id/availability', asyncHandler(controller.toggleAvailability));
  router.delete('/owner/listings/:id', asyncHandler(controller.remove));

  return router;
}
