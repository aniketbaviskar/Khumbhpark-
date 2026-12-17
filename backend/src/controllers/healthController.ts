import { Request, Response } from 'express';
import { DatabaseClient } from '../config/database.ts';

export interface DbInitStatus {
  initialized: boolean;
  error?: string | null;
}

export function createHealthController(
  db: DatabaseClient,
  getDbStatus?: () => DbInitStatus
) {
  return {
    check: async (req: Request, res: Response): Promise<void> => {
      const initStatus = getDbStatus ? getDbStatus() : { initialized: true, error: null };
      const dbOk = initStatus.initialized ? await db.healthCheck() : false;
      const timestamp = new Date().toISOString();
      const uptimeSeconds = Math.floor(process.uptime());

      if (!initStatus.initialized || !dbOk) {
        res.status(503).json({
          success: false,
          status: 'degraded',
          service: 'kumbhpark-backend',
          database: {
            connected: false,
            initialized: initStatus.initialized,
            client: db.client,
            ...(initStatus.error ? { reason: initStatus.error } : {}),
          },
          code: 'SERVICE_UNAVAILABLE',
          message: 'Database temporarily unavailable.',
          data: {
            status: 'degraded',
            db: db.client,
            tenantId: req.tenantId,
            timestamp,
            uptimeSeconds,
          },
        });
        return;
      }

      res.status(200).json({
        success: true,
        status: 'ok',
        service: 'kumbhpark-backend',
        database: {
          connected: true,
          initialized: true,
          client: db.client,
        },
        data: {
          status: 'ok',
          db: db.client,
          tenantId: req.tenantId,
          timestamp,
          uptimeSeconds,
        },
      });
    },
  };
}
