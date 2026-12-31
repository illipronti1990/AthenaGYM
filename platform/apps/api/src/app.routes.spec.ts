import { NestFactory } from '@nestjs/core';
import type { LoggerService } from '@nestjs/common';

describe('API routes', () => {
  it('boots and never maps the same route twice', async () => {
    process.env.REDIS_URL = '';
    process.env.SUPABASE_URL = 'http://localhost';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test';
    const { AppModule } = await import('./app.module');
    const routes: string[] = [];
    const collect = (message: unknown) => {
      const route = /^Mapped \{(.+)\} route/.exec(String(message))?.[1];
      if (route) routes.push(route);
    };
    const logger: LoggerService = { log: collect, error: () => undefined, warn: () => undefined };
    const app = await NestFactory.create(AppModule, { logger, abortOnError: false });
    await app.init();
    await app.close();

    expect(routes.length).toBeGreaterThan(100);
    // Nest silently serves only the first one, so the second module is never reached.
    expect(routes.filter((r, i) => routes.indexOf(r) !== i)).toEqual([]);
  }, 60_000);
});
