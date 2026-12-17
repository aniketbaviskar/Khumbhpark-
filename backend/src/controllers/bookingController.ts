import { Request, Response } from 'express';
import { VehicleCategory } from '../models/types.ts';
import { BookingService } from '../services/bookingService.ts';
import { AppError } from '../utils/appError.ts';
import { validateBookingRequestInput } from '../validators/schemas.ts';

export function createBookingController(bookingService: BookingService) {
  return {
    quote: async (req: Request, res: Response): Promise<void> => {
      const parkingId = typeof req.body?.parkingId === 'string' ? req.body.parkingId.trim() : '';
      const date = typeof req.body?.date === 'string' ? req.body.date.trim() : '';
      const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime.trim() : '';
      const endTime = typeof req.body?.endTime === 'string' ? req.body.endTime.trim() : '';
      const vc = req.body?.vehicleCategory as VehicleCategory | undefined;
      if (!parkingId || !date || !startTime || !endTime) {
        throw AppError.validation('parkingId, date, startTime, and endTime are required.');
      }
      const result = await bookingService.quoteBooking(req.tenantId, {
        parkingId,
        date,
        startTime,
        endTime,
        vehicleCategory: vc,
      });
      res.status(200).json({ success: true, data: result });
    },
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

    checkIn: async (req: Request, res: Response): Promise<void> => {
      const qrToken = typeof req.body?.qrToken === 'string' ? req.body.qrToken : undefined;
      const booking = await bookingService.checkInByOwner(
        req.actor,
        String(req.params.id),
        qrToken
      );
      res.status(200).json({
        success: true,
        message: 'Vehicle checked in.',
        data: { booking },
      });
    },

    checkOut: async (req: Request, res: Response): Promise<void> => {
      const booking = await bookingService.checkOutByOwner(req.actor, String(req.params.id));
      res.status(200).json({
        success: true,
        message: 'Vehicle checked out and booking completed.',
        data: { booking },
      });
    },

    extend: async (req: Request, res: Response): Promise<void> => {
      const newEndTime = typeof req.body?.newEndTime === 'string' ? req.body.newEndTime.trim() : '';
      if (!newEndTime) {
        throw AppError.validation('newEndTime (HH:MM) is required.');
      }
      const booking = await bookingService.extendBookingByVisitor(
        req.actor,
        String(req.params.id),
        newEndTime
      );
      res.status(200).json({
        success: true,
        message: `Booking extended until ${newEndTime}.`,
        data: { booking },
      });
    },
  };
}
