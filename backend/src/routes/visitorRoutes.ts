import { Router } from 'express';
import { createVisitorController } from '../controllers/visitorController.ts';
import { requireAuth, requireRole } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createVisitorRoutes(controller: ReturnType<typeof createVisitorController>): Router {
  const router = Router();
  router.get('/visitors/me', requireRole('visitor'), asyncHandler(controller.getMine));
  router.patch('/visitors/me', requireRole('visitor'), asyncHandler(controller.updateMine));
  router.delete('/visitors/me', requireRole('visitor'), asyncHandler(controller.deleteMine));

  router.get('/visitors', requireRole('admin'), asyncHandler(controller.listAll));
  router.get('/visitors/:id', requireAuth, asyncHandler(controller.getById));
  router.patch('/visitors/:id/status', requireRole('admin'), asyncHandler(controller.updateStatus));
  return router;
}
