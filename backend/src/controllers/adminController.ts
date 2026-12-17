import { Request, Response } from 'express';
import { DocumentVerificationStatus } from '../models/types.ts';
import { AdminService } from '../services/adminService.ts';
import { AuditService } from '../services/auditService.ts';
import { ReportService } from '../services/reportService.ts';
import { SupportService } from '../services/supportService.ts';
import { AppError } from '../utils/appError.ts';

export function createAdminController(
  adminService: AdminService,
  auditService: AuditService,
  reportService: ReportService,
  supportService?: SupportService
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

    verifyDocument: async (req: Request, res: Response): Promise<void> => {
      const status = req.body?.status;
      if (status !== 'verified' && status !== 'rejected') {
        throw AppError.validation('Status must be verified or rejected.');
      }
      const notes = typeof req.body?.notes === 'string' ? req.body.notes : undefined;
      const document = await adminService.verifyDocument(
        req.actor,
        String(req.params.id),
        status,
        notes
      );
      res.status(200).json({
        success: true,
        message: `Document ${status}.`,
        data: { document },
      });
    },

    listDocuments: async (req: Request, res: Response): Promise<void> => {
      const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
      const status: DocumentVerificationStatus | undefined =
        statusParam === 'pending' || statusParam === 'verified' || statusParam === 'rejected'
          ? statusParam
          : undefined;
      const documents = await adminService.listDocuments(req.actor, status);
      res.status(200).json({ success: true, data: { documents } });
    },

    updateListingCapacity: async (req: Request, res: Response): Promise<void> => {
      const capacity = Number(req.body?.capacity);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      const listing = await adminService.updateListingCapacity(
        req.actor,
        String(req.params.id),
        capacity,
        reason
      );
      res.status(200).json({
        success: true,
        message: `Listing capacity updated to ${listing.capacity}.`,
        data: { listing },
      });
    },

    getSettings: async (req: Request, res: Response): Promise<void> => {
      const settings = await adminService.getPlatformSettings(req.actor);
      res.status(200).json({ success: true, data: { settings } });
    },

    updateSettings: async (req: Request, res: Response): Promise<void> => {
      const settings = await adminService.updatePlatformSettings(req.actor, {
        commissionBps: Number(req.body?.commissionBps),
        taxBps: Number(req.body?.taxBps),
        bookingHoldMinutes: Number(req.body?.bookingHoldMinutes),
        cancellationFreeHours: Number(req.body?.cancellationFreeHours),
      });
      res.status(200).json({
        success: true,
        message: 'Platform settings updated.',
        data: { settings },
      });
    },

    listPayouts: async (req: Request, res: Response): Promise<void> => {
      const payouts = await adminService.listPayouts(req.actor);
      res.status(200).json({ success: true, data: { payouts } });
    },

    createPayout: async (req: Request, res: Response): Promise<void> => {
      const ownerId = typeof req.body?.ownerId === 'string' ? req.body.ownerId.trim() : '';
      const amountInr = Number(req.body?.amountInr);
      const referenceNote =
        typeof req.body?.referenceNote === 'string' ? req.body.referenceNote : '';
      const payout = await adminService.settleOwnerPayout(req.actor, {
        ownerId,
        amountInr,
        referenceNote,
      });
      res.status(201).json({
        success: true,
        message: `Payout of ₹${payout.amountInr} settled.`,
        data: { payout },
      });
    },

    listSupportMessages: async (req: Request, res: Response): Promise<void> => {
      if (!supportService) {
        res.status(200).json({ success: true, data: { supportMessages: [] } });
        return;
      }
      const supportMessages = await supportService.listForAdmin(req.actor);
      res.status(200).json({ success: true, data: { supportMessages } });
    },

    resolveSupportMessage: async (req: Request, res: Response): Promise<void> => {
      if (!supportService) {
        throw AppError.notFound('Support service unavailable.');
      }
      const status = req.body?.status;
      if (status !== 'in_progress' && status !== 'resolved') {
        throw AppError.validation('Status must be in_progress or resolved.');
      }
      const note = typeof req.body?.note === 'string' ? req.body.note : '';
      const supportMessage = await supportService.resolve(
        req.actor,
        String(req.params.id),
        status,
        note
      );
      res.status(200).json({
        success: true,
        message: `Support ticket marked ${status}.`,
        data: { supportMessage },
      });
    },
  };
}
