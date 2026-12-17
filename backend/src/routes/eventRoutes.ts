import { Router } from 'express';
import { createEventController } from '../controllers/eventController.ts';
import { requireRole } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createEventRoutes(controller: ReturnType<typeof createEventController>): Router {
  const router = Router();
  router.get('/events', asyncHandler(controller.list));
  router.get('/events/:id', asyncHandler(controller.getById));
  router.post('/events', requireRole('admin'), asyncHandler(controller.create));
  router.patch('/events/:id', requireRole('admin'), asyncHandler(controller.update));
  router.delete('/events/:id', requireRole('admin'), asyncHandler(controller.remove));
  return router;
}
