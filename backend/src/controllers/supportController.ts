import { Request, Response } from 'express';
import { ReviewService } from '../services/reviewService.ts';
import { SupportService } from '../services/supportService.ts';
import { AppError } from '../utils/appError.ts';

export function createSupportController(
  supportService: SupportService,
  reviewService: ReviewService
) {
  return {
    submitSupportMessage: async (req: Request, res: Response): Promise<void> => {
      const msg = await supportService.submitMessage(req.actor, {
        name: typeof req.body?.name === 'string' ? req.body.name : '',
        email: typeof req.body?.email === 'string' ? req.body.email : '',
        topic: typeof req.body?.topic === 'string' ? req.body.topic : 'other',
        message: typeof req.body?.message === 'string' ? req.body.message : '',
      });
      res.status(201).json({
        success: true,
        message: `Support request recorded (${msg.referenceCode}).`,
        data: { supportMessage: msg },
      });
    },

    listParkingReviews: async (req: Request, res: Response): Promise<void> => {
      const data = await reviewService.listForParking(req.actor.tenantId, String(req.params.id));
      res.status(200).json({ success: true, data });
    },

    createBookingReview: async (req: Request, res: Response): Promise<void> => {
      const rating = Number(req.body?.rating);
      const comment = typeof req.body?.comment === 'string' ? req.body.comment : '';
      if (!Number.isFinite(rating)) {
        throw AppError.validation('Valid rating (1-5) is required.');
      }
      const review = await reviewService.createForBooking(req.actor, String(req.params.id), {
        rating,
        comment,
      });
      res.status(201).json({
        success: true,
        message: 'Thank you for your review!',
        data: { review },
      });
    },
  };
}
