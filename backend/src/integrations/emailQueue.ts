import { EnvConfig } from '../config/env.ts';
import { logger } from '../config/logger.ts';

export interface EmailEvent {
  eventType:
    | 'ListingSubmitted'
    | 'ListingModerated'
    | 'BookingRequested'
    | 'BookingDecided'
    | 'BookingExpired'
    | 'PasswordResetRequested';
  recipientUserId?: string;
  subject: string;
  summary: string;
  requestId?: string;
}

interface QueuedJob {
  event: EmailEvent;
  attempts: number;
}

export class EmailQueue {
  private readonly cfg: EnvConfig;
  private readonly dlq: Array<{ event: EmailEvent; error: string; failedAt: string }> = [];
  private readonly maxRetries = 3;

  constructor(cfg: EnvConfig) {
    this.cfg = cfg;
  }

  enqueue(event: EmailEvent): void {
    if (this.cfg.emailProvider === 'disabled' || this.cfg.nodeEnv === 'test') {
      return;
    }
    const job: QueuedJob = { event, attempts: 0 };
    setImmediate(() => {
      void this.processWithRetry(job);
    });
  }

  private async processWithRetry(job: QueuedJob): Promise<void> {
    job.attempts += 1;
    try {
      await this.dispatch(job.event);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Email send failure';
      if (job.attempts < this.maxRetries) {
        const delayMs = 200 * Math.pow(2, job.attempts);
        setTimeout(() => {
          void this.processWithRetry(job);
        }, delayMs);
      } else {
        this.dlq.push({
          event: job.event,
          error: msg,
          failedAt: new Date().toISOString(),
        });
        logger.error('email_dlq_moved', {
          requestId: job.event.requestId,
          eventType: job.event.eventType,
          attempts: job.attempts,
          error: msg,
        });
      }
    }
  }

  private async dispatch(event: EmailEvent): Promise<void> {
    if (this.cfg.emailProvider === 'webhook' && this.cfg.emailWebhookUrl) {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (this.cfg.emailApiKey) {
        headers['Authorization'] = `Bearer ${this.cfg.emailApiKey}`;
      }
      const res = await fetch(this.cfg.emailWebhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          eventType: event.eventType,
          recipientUserId: event.recipientUserId,
          subject: event.subject,
          summary: event.summary,
          requestId: event.requestId,
        }),
      });
      if (!res.ok) {
        throw new Error(`Email webhook returned HTTP ${res.status}`);
      }
      return;
    }

    // Console adapter for local development when external email provider is not yet selected
    logger.info('email_dispatched', {
      requestId: event.requestId,
      eventType: event.eventType,
      recipientUserId: event.recipientUserId,
      subject: event.subject,
    });
  }

  getDeadLetterCount(): number {
    return this.dlq.length;
  }
}
