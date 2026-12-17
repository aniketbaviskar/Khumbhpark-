import { Request, Response } from 'express';
import { EventService } from '../services/eventService.ts';
import { validateEventInput, validateEventUpdateInput } from '../validators/schemas.ts';

export function createEventController(eventService: EventService) {
  return {
    list: async (req: Request, res: Response): Promise<void> => {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const area = typeof req.query.area === 'string' ? req.query.area : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const events = await eventService.listPublic(req.actor.tenantId, { status, area, category });
      res.status(200).json({ success: true, data: { events } });
    },

    getById: async (req: Request, res: Response): Promise<void> => {
      const event = await eventService.getById(req.actor.tenantId, String(req.params.id));
      res.status(200).json({ success: true, data: { event } });
    },

    create: async (req: Request, res: Response): Promise<void> => {
      const input = validateEventInput(req.body || {});
      const event = await eventService.create(req.actor, input);
      res.status(201).json({
        success: true,
        message: 'Event created successfully.',
        data: { event },
      });
    },

    update: async (req: Request, res: Response): Promise<void> => {
      const patch = validateEventUpdateInput(req.body || {});
      const event = await eventService.update(req.actor, String(req.params.id), patch);
      res.status(200).json({
        success: true,
        message: 'Event updated successfully.',
        data: { event },
      });
    },

    remove: async (req: Request, res: Response): Promise<void> => {
      await eventService.remove(req.actor, String(req.params.id));
      res.status(200).json({
        success: true,
        message: 'Event deleted successfully.',
      });
    },
  };
}
