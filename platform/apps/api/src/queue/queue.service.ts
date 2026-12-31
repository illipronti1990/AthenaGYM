import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

export const QUEUE_NAMES = [
  'emails',
  'exports',
  'reports',
  'webhooks',
  'ai',
  'whatsapp',
  'reminders',
] as const;

export type QueueName = (typeof QUEUE_NAMES)[number];

/** A slow cold start can miss the first connection; do not leave the instance without queues for good. */
const RETRY_AFTER_MS = 30_000;

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private connection: Redis | null = null;
  private queues = new Map<string, Queue>();
  private disabled = false;
  private readonly url: string | undefined;
  private retryAt = 0;
  /** Settles once the first connection attempt succeeds or queues are disabled. */
  private ready: Promise<void> = Promise.resolve();

  constructor(private readonly config: ConfigService) {
    this.url = this.config.get<string>('REDIS_URL');
    if (!this.url) {
      this.logger.warn('REDIS_URL not set — queue producers disabled');
      this.disabled = true;
      return;
    }
    this.connect(this.url);
  }

  private connect(url: string) {
    this.disabled = false;
    const connection = new Redis(url, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      connectTimeout: 3000,
    });
    connection.on('error', (e) => this.logger.debug(`Queue redis error: ${e.message}`));
    this.connection = connection;
    this.ready = connection.connect().then(
      () => {
        for (const name of QUEUE_NAMES) {
          const queue = new Queue(name, { connection });
          queue.on('error', (e) => this.logger.debug(`Queue ${name} error: ${e.message}`));
          this.queues.set(name, queue);
        }
      },
      (e) => {
        this.logger.warn(`Queue redis connect failed: ${e instanceof Error ? e.message : e}`);
        this.disabled = true;
        this.retryAt = Date.now() + RETRY_AFTER_MS;
        this.connection = null;
        // Without this ioredis keeps retrying forever and floods the log.
        connection.disconnect();
      },
    );
  }

  /** Waits for the connection, trying again when the last attempt failed long enough ago. */
  private async whenReady() {
    await this.ready;
    if (this.disabled && this.url && Date.now() >= this.retryAt) this.connect(this.url);
    await this.ready;
  }

  async onModuleDestroy() {
    for (const q of this.queues.values()) await q.close().catch(() => undefined);
    if (this.connection) await this.connection.quit().catch(() => undefined);
  }

  async enqueue(
    name: QueueName,
    jobName: string,
    data: Record<string, unknown>,
    opts?: { delayMs?: number; jobId?: string },
  ) {
    await this.whenReady();
    if (this.disabled) {
      this.logger.debug(`skip enqueue ${name}/${jobName} (redis disabled)`);
      return { ok: false, reason: 'redis_disabled' as const };
    }
    const q = this.queues.get(name);
    if (!q) return { ok: false, reason: 'unknown_queue' as const };
    const job = await q.add(jobName, data, {
      delay: opts?.delayMs,
      jobId: opts?.jobId,
      removeOnComplete: 100,
      removeOnFail: 200,
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    });
    return { ok: true as const, jobId: job.id };
  }

  async counts() {
    const out: Record<string, Record<string, number>> = {};
    await this.whenReady();
    if (this.disabled) return out;
    for (const [name, q] of this.queues) {
      try {
        out[name] = await q.getJobCounts(
          'waiting',
          'active',
          'completed',
          'failed',
          'delayed',
        );
      } catch {
        out[name] = {};
      }
    }
    return out;
  }
}
