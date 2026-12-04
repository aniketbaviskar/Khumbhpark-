import { Router } from 'express';
import { createSearchController } from '../controllers/searchController.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createSearchRoutes(controller: ReturnType<typeof createSearchController>): Router {
  const router = Router();

  router.get('/areas', asyncHandler(controller.listAreas));
  router.get('/listings', asyncHandler(controller.searchListings));
  router.get('/listings/:id', asyncHandler(controller.getListingById));
  router.get('/listings/:id/availability', asyncHandler(controller.checkAvailability));

  return router;
}
