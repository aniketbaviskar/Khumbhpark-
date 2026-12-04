import { Request, Response } from 'express';
import { AdminService } from '../services/adminService.ts';
import { AuditService } from '../services/auditService.ts';
import { ReportService } from '../services/reportService.ts';
import { AppError } from '../utils/appError.ts';

export function createAdminController(
  adminService: AdminService,
  auditService: AuditService,
  reportService: ReportService
) {
  return {
    overview: async (req: Request, res: Response): Promise<void> => {
      const overview = await adminService.getOverview(req.actor);
      res.status(200).json({ success: true, data: overview });
    },

    listListings: async (req: Request, res: Response): Promise<void> => {
      const listings = await adminService.listListings(req.actor, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
      });
      res.status(200).json({ success: true, data: { listings } });
    },

    moderateListing: async (req: Request, res: Response): Promise<void> => {
      const decision = req.body?.decision;
      if (decision !== 'approved' && decision !== 'rejected') {
        throw AppError.validation('Decision must be approved or rejected.');
      }
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const listing = await adminService.moderateListing(
        req.actor,
        String(req.params.id),
        decision,
        reason
      );
      res.status(200).json({
        success: true,
        message: `Listing ${decision}.`,
        data: { listing },
      });
    },

    suspendListing: async (req: Request, res: Response): Promise<void> => {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      const listing = await adminService.toggleSuspendListing(
        req.actor,
        String(req.params.id),
        reason
      );
      res.status(200).json({
        success: true,
        message: listing.suspendedByAdmin ? 'Listing suspended.' : 'Listing reactivated.',
        data: { listing },
      });
    },

    listUsers: async (req: Request, res: Response): Promise<void> => {
      const users = await adminService.listUsers(req.actor, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
      });
      res.status(200).json({ success: true, data: { users } });
    },

    suspendUser: async (req: Request, res: Response): Promise<void> => {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      const user = await adminService.toggleSuspendUser(
        req.actor,
        String(req.params.id),
        reason
      );
      res.status(200).json({
        success: true,
        message: `User status updated to ${user.status}.`,
        data: { user },
      });
    },

    promoteUser: async (req: Request, res: Response): Promise<void> => {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      const user = await adminService.promoteUserToAdmin(
        req.actor,
        String(req.params.id),
        reason
      );
      res.status(200).json({
        success: true,
        message: `${user.name} promoted to Admin.`,
        data: { user },
      });
    },

    listBookings: async (req: Request, res: Response): Promise<void> => {
      const bookings = await adminService.listBookings(req.actor, {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
      });
      res.status(200).json({ success: true, data: { bookings } });
    },

    overrideBooking: async (req: Request, res: Response): Promise<void> => {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      const booking = await adminService.overrideBooking(
        req.actor,
        String(req.params.id),
        reason
      );
      res.status(200).json({
        success: true,
        message: 'Booking cancelled by admin override.',
        data: { booking },
      });
    },

    listReports: async (req: Request, res: Response): Promise<void> => {
      const reports = await reportService.listForAdmin(req.actor);
      res.status(200).json({ success: true, data: { reports } });
    },

    resolveReport: async (req: Request, res: Response): Promise<void> => {
      const status = req.body?.status;
      if (status !== 'reviewed' && status !== 'closed') {
        throw AppError.validation('Status must be reviewed or closed.');
      }
      const note = typeof req.body?.note === 'string' ? req.body.note : '';
      const report = await reportService.resolve(
        req.actor,
        String(req.params.id),
        status,
        note
      );
      res.status(200).json({
        success: true,
        message: `Report marked ${status}.`,
        data: { report },
      });
    },

    listAuditLogs: async (req: Request, res: Response): Promise<void> => {
      const auditLogs = await auditService.listForAdmin(req.actor);
      res.status(200).json({ success: true, data: { auditLogs } });
    },

    exportCsv: async (req: Request, res: Response): Promise<void> => {
      const scope = req.params.scope;
      if (scope !== 'listings' && scope !== 'bookings') {
        throw AppError.validation('Export scope must be listings or bookings.');
      }
      const csv = await adminService.exportCsv(req.actor, scope);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="kumbhpark_${scope}_export.csv"`
      );
      res.status(200).send(csv);
    },
  };
}
