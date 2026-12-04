import { Router } from 'express';
import { createNotificationController } from '../controllers/notificationController.ts';
import { requireAuth } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createNotificationRoutes(
  controller: ReturnType<typeof createNotificationController>
): Router {
  const router = Router();

  router.get('/notifications', requireAuth, asyncHandler(controller.list));
  router.post('/notifications/read', requireAuth, asyncHandler(controller.markAllRead));

  return router;
}
