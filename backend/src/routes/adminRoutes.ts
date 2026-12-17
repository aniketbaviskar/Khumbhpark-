import { Router } from 'express';
import { createAdminController } from '../controllers/adminController.ts';
import { requireRole } from '../middlewares/rbac.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';

export function createAdminRoutes(controller: ReturnType<typeof createAdminController>): Router {
  const router = Router();

  router.use('/admin', requireRole('admin'));
  router.get('/admin/overview', asyncHandler(controller.overview));
  router.get('/admin/listings', asyncHandler(controller.listListings));
  router.post('/admin/listings/:id/moderate', asyncHandler(controller.moderateListing));
  router.post('/admin/listings/:id/suspend', asyncHandler(controller.suspendListing));
  router.get('/admin/users', asyncHandler(controller.listUsers));
  router.post('/admin/users/:id/suspend', asyncHandler(controller.suspendUser));
  router.post('/admin/users/:id/promote', asyncHandler(controller.promoteUser));
  router.get('/admin/bookings', asyncHandler(controller.listBookings));
  router.post('/admin/bookings/:id/override', asyncHandler(controller.overrideBooking));
  router.get('/admin/reports', asyncHandler(controller.listReports));
  router.post('/admin/reports/:id/resolve', asyncHandler(controller.resolveReport));
  router.get('/admin/audit-logs', asyncHandler(controller.listAuditLogs));
  router.get('/admin/exports/:scope', asyncHandler(controller.exportCsv));
  router.get('/admin/documents', asyncHandler(controller.listDocuments));
  router.post('/admin/documents/:id/verify', asyncHandler(controller.verifyDocument));
  router.patch('/admin/listings/:id/capacity', asyncHandler(controller.updateListingCapacity));
  router.get('/admin/settings', asyncHandler(controller.getSettings));
  router.put('/admin/settings', asyncHandler(controller.updateSettings));
  router.get('/admin/payouts', asyncHandler(controller.listPayouts));
  router.post('/admin/payouts', asyncHandler(controller.createPayout));
  router.get('/admin/support-messages', asyncHandler(controller.listSupportMessages));
  router.post('/admin/support-messages/:id/resolve', asyncHandler(controller.resolveSupportMessage));

  return router;
}
