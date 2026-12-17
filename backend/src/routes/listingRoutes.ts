import { Router } from 'express';
import { createListingController } from '../controllers/listingController.ts';
import { requireRole } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createListingRoutes(
  controller: ReturnType<typeof createListingController>
): Router {
  const router = Router();

  router.get('/owner/dashboard', requireRole('owner'), asyncHandler(controller.getDashboard));
  router.get('/owner/profile', requireRole('owner'), asyncHandler(controller.getOwnerProfile));
  router.put('/owner/profile', requireRole('owner'), asyncHandler(controller.upsertOwnerProfile));
  router.post(
    '/owner/media/photo-signature',
    requireRole('owner'),
    asyncHandler(controller.requestPhotoUploadSignature)
  );

  router.use('/owner/listings', requireRole('owner'));
  router.get('/owner/listings', asyncHandler(controller.listOwned));
  router.post('/owner/listings', asyncHandler(controller.create));
  router.put('/owner/listings/:id', asyncHandler(controller.update));
  router.patch('/owner/listings/:id/availability', asyncHandler(controller.toggleAvailability));
  router.patch('/owner/listings/:id/schedule', asyncHandler(controller.updateSchedule));
  router.delete('/owner/listings/:id', asyncHandler(controller.remove));
  router.get('/owner/listings/:id/documents', asyncHandler(controller.listDocuments));
  router.post('/owner/listings/:id/documents', asyncHandler(controller.submitDocument));

  return router;
}
