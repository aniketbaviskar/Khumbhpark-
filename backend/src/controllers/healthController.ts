import { Request, Response } from 'express';
import { DatabaseClient } from '../config/database.ts';
import { AppError } from '../utils/appError.ts';

export function createHealthController(db: DatabaseClient) {
  return {
    check: async (req: Request, res: Response): Promise<void> => {
      const ok = await db.healthCheck();
      if (!ok) {
        throw AppError.serviceUnavailable();
      }
      res.status(200).json({
        success: true,
        data: {
          status: 'ok',
          db: db.client,
          tenantId: req.tenantId,
        },
      });
    },
  };
}
