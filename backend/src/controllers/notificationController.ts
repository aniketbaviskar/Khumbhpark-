import { Request, Response } from 'express';
import { NotificationService } from '../services/notificationService.ts';

export function createNotificationController(notificationService: NotificationService) {
  return {
    list: async (req: Request, res: Response): Promise<void> => {
      const notifications = await notificationService.listForActor(req.actor);
      res.status(200).json({ success: true, data: { notifications } });
    },

    markAllRead: async (req: Request, res: Response): Promise<void> => {
      await notificationService.markAllRead(req.actor);
      res.status(200).json({ success: true, message: 'Notifications marked as read.' });
    },
  };
}
