import { Request, Response } from 'express';
import { BookingService } from '../services/bookingService.ts';
import { AppError } from '../utils/appError.ts';
import { validateBookingRequestInput } from '../validators/schemas.ts';

export function createBookingController(bookingService: BookingService) {
  return {
    create: async (req: Request, res: Response): Promise<void> => {
      const input = validateBookingRequestInput((req.body || {}) as Record<string, unknown>);
      const { booking, idempotentReplay } = await bookingService.requestBooking(req.actor, input);
      res.status(idempotentReplay ? 200 : 201).json({
        success: true,
        message: idempotentReplay
          ? 'Request already recorded.'
          : 'Booking request submitted (Pending owner approval).',
        data: { booking },
      });
    },

    listMine: async (req: Request, res: Response): Promise<void> => {
      const bookings = await bookingService.listForVisitor(req.actor);
      res.status(200).json({ success: true, data: { bookings } });
    },

    cancel: async (req: Request, res: Response): Promise<void> => {
      const { booking, alreadyCancelled } = await bookingService.cancelByVisitor(
        req.actor,
        String(req.params.id)
      );
      res.status(200).json({
        success: true,
        message: alreadyCancelled
          ? 'Booking already cancelled.'
          : 'Booking cancelled and slot released.',
        data: { booking },
      });
    },

    listForOwner: async (req: Request, res: Response): Promise<void> => {
      const bookings = await bookingService.listForOwner(req.actor);
      res.status(200).json({ success: true, data: { bookings } });
    },

    decide: async (req: Request, res: Response): Promise<void> => {
      const decision = req.body?.decision;
      if (decision !== 'accepted' && decision !== 'rejected') {
        throw AppError.validation('Decision must be accepted or rejected.');
      }
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const booking = await bookingService.decideByOwner(
        req.actor,
        String(req.params.id),
        decision,
        reason
      );
      res.status(200).json({
        success: true,
        message: `Booking ${decision}.`,
        data: { booking },
      });
    },
  };
}
