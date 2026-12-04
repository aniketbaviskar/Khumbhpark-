import { Router } from 'express';
import { createReportController } from '../controllers/reportController.ts';
import { requireAuth } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createReportRoutes(
  controller: ReturnType<typeof createReportController>
): Router {
  const router = Router();

  router.post('/reports', requireAuth, asyncHandler(controller.submit));

  return router;
}
