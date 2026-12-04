import { Request, Response } from 'express';
import { ReportService } from '../services/reportService.ts';
import { AppError } from '../utils/appError.ts';

export function createReportController(reportService: ReportService) {
  return {
    submit: async (req: Request, res: Response): Promise<void> => {
      const targetType = req.body?.targetType;
      const targetId = typeof req.body?.targetId === 'string' ? req.body.targetId.trim() : '';
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';

      if ((targetType !== 'listing' && targetType !== 'user') || !targetId) {
        throw AppError.validation('Valid targetType (listing|user) and targetId are required.');
      }

      const report = await reportService.submit(req.actor, targetType, targetId, reason);
      res.status(201).json({
        success: true,
        message: 'Report submitted to our moderation team.',
        data: { report },
      });
    },
  };
}
