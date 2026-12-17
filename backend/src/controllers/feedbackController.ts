import { Request, Response } from 'express';
import { FeedbackService } from '../services/feedbackService.ts';
import { validateFeedbackInput, validateFeedbackUpdateInput } from '../validators/schemas.ts';

export function createFeedbackController(feedbackService: FeedbackService) {
  return {
    create: async (req: Request, res: Response): Promise<void> => {
      const input = validateFeedbackInput(req.body || {});
      const feedback = await feedbackService.create(req.actor, input);
      res.status(201).json({
        success: true,
        message: 'Thank you for sharing your feedback.',
        data: { feedback },
      });
    },

    listMine: async (req: Request, res: Response): Promise<void> => {
      const feedback = await feedbackService.listMine(req.actor);
      res.status(200).json({ success: true, data: { feedback } });
    },

    listAdmin: async (req: Request, res: Response): Promise<void> => {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const feedback = await feedbackService.listForAdmin(req.actor, { status, category });
      res.status(200).json({ success: true, data: { feedback } });
    },

    updateStatus: async (req: Request, res: Response): Promise<void> => {
      const input = validateFeedbackUpdateInput(req.body || {});
      const feedback = await feedbackService.updateStatus(
        req.actor,
        String(req.params.id),
        input.status,
        input.adminNote
      );
      res.status(200).json({
        success: true,
        message: `Feedback marked as ${input.status}.`,
        data: { feedback },
      });
    },

    remove: async (req: Request, res: Response): Promise<void> => {
      await feedbackService.remove(req.actor, String(req.params.id));
      res.status(200).json({
        success: true,
        message: 'Feedback removed.',
      });
    },
  };
}
