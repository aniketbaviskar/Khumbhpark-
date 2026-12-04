import { DatabaseClient, DbExecutor } from '../config/database.ts';
import { EmailEvent, EmailQueue } from '../integrations/emailQueue.ts';
import { Actor, InAppNotification } from '../models/types.ts';
import { notificationRepository } from '../repositories/notificationRepository.ts';

export class NotificationService {
  private readonly db: DatabaseClient;
  private readonly emailQueue: EmailQueue;

  constructor(db: DatabaseClient, emailQueue: EmailQueue) {
    this.db = db;
    this.emailQueue = emailQueue;
  }

  async pushInApp(
    tx: DbExecutor,
    tenantId: string,
    input: {
      userId: string;
      title: string;
      message: string;
      variant: InAppNotification['variant'];
    }
  ): Promise<InAppNotification> {
    return notificationRepository.create(tx, tenantId, input);
  }

  enqueueEmail(event: EmailEvent): void {
    this.emailQueue.enqueue(event);
  }

  async listForActor(actor: Actor): Promise<InAppNotification[]> {
    return notificationRepository.listForActor(this.db, actor);
  }

  async markAllRead(actor: Actor): Promise<void> {
    return notificationRepository.markAllRead(this.db, actor);
  }
}
