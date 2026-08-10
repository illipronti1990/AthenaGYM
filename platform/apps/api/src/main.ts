import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import compression from 'compression';
import { startOtelIfConfigured } from './observability/otel';
import { AppModule } from './app.module';
import { PinoNestLogger } from './observability/observability.core';
import { setupMovvoSwagger } from './swagger';

async function bootstrap() {
  startOtelIfConfigured('movvo-api');
  const app = await NestFactory.create(AppModule, {
    logger: new PinoNestLogger(),
  });
  app.use(compression());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  const origins = (
    process.env.CORS_ORIGINS ||
    (process.env.NODE_ENV === 'production'
      ? 'https://movvoerp.com.br,https://www.movvoerp.com.br,https://athena-gym.vercel.app'
      : 'http://localhost:3000')
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  app.enableCors({ origin: origins, credentials: true });
  app.setGlobalPrefix('api/v1');

  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '0.0.0.0';
  setupMovvoSwagger(app, { localPort: port });

  await app.listen(port, host);
  // eslint-disable-next-line no-console
  console.log(`Movvo API listening on http://${host}:${port}/api/v1`);
  if (process.env.ENABLE_SWAGGER !== 'false') {
    // eslint-disable-next-line no-console
    console.log(`Swagger UI: http://localhost:${port}/api/v1/docs`);
  }
}

bootstrap();
