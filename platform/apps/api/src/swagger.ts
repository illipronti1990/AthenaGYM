import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Request, Response } from 'express';

/** swagger-ui-dist assets are unreliable on Vercel serverless — load from CDN. */
const SWAGGER_UI_VERSION = '5.18.2';
const SWAGGER_UI_CDN = `https://unpkg.com/swagger-ui-dist@${SWAGGER_UI_VERSION}`;

function buildSwaggerHtml(docsJsonUrl: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Movvo ERP API</title>
  <link rel="stylesheet" href="${SWAGGER_UI_CDN}/swagger-ui.css" />
  <link rel="icon" type="image/png" href="${SWAGGER_UI_CDN}/favicon-32x32.png" sizes="32x32" />
  <style>
    html { box-sizing: border-box; overflow-y: scroll; }
    *, *:before, *:after { box-sizing: inherit; }
    body { margin: 0; background: #fafafa; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${SWAGGER_UI_CDN}/swagger-ui-bundle.js" crossorigin></script>
  <script src="${SWAGGER_UI_CDN}/swagger-ui-standalone-preset.js" crossorigin></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: ${JSON.stringify(docsJsonUrl)},
        dom_id: '#swagger-ui',
        deepLinking: true,
        persistAuthorization: true,
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: 'StandaloneLayout',
      });
    };
  </script>
</body>
</html>`;
}

export function isSwaggerEnabled(): boolean {
  if (process.env.ENABLE_SWAGGER === 'true') return true;
  if (process.env.ENABLE_SWAGGER === 'false') return false;
  // Off in production by default (set ENABLE_SWAGGER=true to opt in).
  return process.env.NODE_ENV !== 'production' && process.env.VERCEL_ENV !== 'production';
}

export function setupMovvoSwagger(app: INestApplication, opts?: { localPort?: number }) {
  if (!isSwaggerEnabled()) return;

  const builder = new DocumentBuilder()
    .setTitle('Movvo ERP API')
    .setDescription(
      'PaaS official API — G-17 scale/observability. Public API under /api/v1/public.',
    )
    .setVersion('0.14.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', name: 'X-Company-Id', in: 'header' }, 'company')
    .addApiKey({ type: 'apiKey', name: 'X-Unit-Id', in: 'header' }, 'unit')
    .addServer('https://api.movvoerp.com.br', 'Production');

  if (opts?.localPort) {
    builder.addServer(`http://localhost:${opts.localPort}`, 'Local');
  }

  const document = SwaggerModule.createDocument(app, builder.build());
  const http = app.getHttpAdapter().getInstance();

  const sendHtml = (_req: Request, res: Response) => {
    res.type('html').send(buildSwaggerHtml('/api/v1/docs-json'));
  };

  http.get('/api/v1/docs-json', (_req: Request, res: Response) => {
    res.json(document);
  });
  http.get('/api/v1/docs', sendHtml);
  http.get('/api/v1/docs/', sendHtml);
}
