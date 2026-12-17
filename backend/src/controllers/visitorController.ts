import { Request, Response } from 'express';
import { VisitorService } from '../services/visitorService.ts';
import { AppError } from '../utils/appError.ts';
import { clearCookie } from '../utils/cookies.ts';
import { EnvConfig } from '../config/env.ts';
import { SESSION_COOKIE_NAME } from '../constants/index.ts';
import { validateProfileUpdateInput } from '../validators/schemas.ts';

export function createVisitorController(visitorService: VisitorService, cfg: EnvConfig) {
  return {
    getMine: async (req: Request, res: Response): Promise<void> => {
      const visitor = await visitorService.getOrCreateForActor(req.actor);
      res.status(200).json({ success: true, data: { visitor } });
    },

    updateMine: async (req: Request, res: Response): Promise<void> => {
      const input = validateProfileUpdateInput(req.body || {});
      const visitor = await visitorService.updateMine(req.actor, input);
      res.status(200).json({
        success: true,
        message: 'Visitor profile updated.',
        data: { visitor },
      });
    },

    deleteMine: async (req: Request, res: Response): Promise<void> => {
      await visitorService.deleteMine(req.actor);
      clearCookie(res, SESSION_COOKIE_NAME, cfg.nodeEnv === 'production');
      res.status(200).json({
        success: true,
        message: 'Visitor profile deleted.',
      });
    },

    listAll: async (req: Request, res: Response): Promise<void> => {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const visitors = await visitorService.listAll(req.actor, { q, status });
      res.status(200).json({ success: true, data: { visitors } });
    },

    getById: async (req: Request, res: Response): Promise<void> => {
      const visitor = await visitorService.getById(req.actor, String(req.params.id));
      res.status(200).json({ success: true, data: { visitor } });
    },

    updateStatus: async (req: Request, res: Response): Promise<void> => {
      const status = req.body?.status;
      if (status !== 'active' && status !== 'suspended') {
        throw AppError.validation('Status must be active or suspended.');
      }
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
      if (!reason) {
        throw AppError.validation('Reason is required to update visitor status.');
      }
      const visitor = await visitorService.adminUpdateStatus(
        req.actor,
        String(req.params.id),
        status,
        reason
      );
      res.status(200).json({
        success: true,
        message: `Visitor ${status === 'suspended' ? 'suspended' : 'reactivated'}.`,
        data: { visitor },
      });
    },
  };
}
