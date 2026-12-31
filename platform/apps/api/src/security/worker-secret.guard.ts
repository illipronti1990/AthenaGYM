import { createHash, timingSafeEqual } from 'crypto';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const WORKER_SECRET_HEADER = 'x-worker-secret';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Machine-to-machine access for the worker. Closed unless WORKER_API_SECRET is configured. */
@Injectable()
export class WorkerSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('WORKER_API_SECRET')?.trim();
    const received = context.switchToHttp().getRequest().headers[WORKER_SECRET_HEADER];
    if (
      !expected ||
      typeof received !== 'string' ||
      !timingSafeEqual(digest(received), digest(expected))
    ) {
      throw new UnauthorizedException('Invalid worker credentials');
    }
    return true;
  }
}
