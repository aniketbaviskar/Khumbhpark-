import { Router } from 'express';
import { createFeedbackController } from '../controllers/feedbackController.ts';
import { requireAuth, requireRole } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createFeedbackRoutes(
  controller: ReturnType<typeof createFeedbackController>
): Router {
  const router = Router();
  router.post('/feedback', requireAuth, asyncHandler(controller.create));
  router.get('/feedback/me', requireAuth, asyncHandler(controller.listMine));
  router.get('/feedback', requireRole('admin'), asyncHandler(controller.listAdmin));
  router.patch('/feedback/:id', requireRole('admin'), asyncHandler(controller.updateStatus));
  router.delete('/feedback/:id', requireAuth, asyncHandler(controller.remove));
  return router;
}
