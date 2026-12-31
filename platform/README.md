# Movvo ERP — Platform

Produto oficial: **Next.js + NestJS + Supabase + Worker BullMQ/Redis**.  
Excel/VBA = import/export. FastAPI em `cloud/api` = **congelado**.

```
platform/
  apps/web                 /app/analytics/*
  apps/api                 AnalyticsModule
  apps/worker              analytics/predictions/warehouse/exports
  apps/ai-service          stub
  packages/sdk-bi          KPIs + churn/lead heuristics + CSV
  packages/shared
  supabase/migrations
  infrastructure/monitoring
  tests/
```

## Setup

```bash
cd platform
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
cp apps/worker/.env.example apps/worker/.env   # só se for rodar o worker
docker compose up -d redis                     # opcional: sem Redis, cache e filas ficam desligados
```

Preencha `SUPABASE_URL` e as chaves nos `.env` com um projeto Supabase **ativo** e com todas as
migrations de `supabase/migrations` aplicadas. Use um projeto separado do de produção: o ambiente
local grava no banco configurado.

```bash
pnpm dev          # API :3001 + web :3000 (compila packages/* antes)
pnpm dev:worker   # opcional, exige Redis
curl http://localhost:3001/api/v1/health
```

## Deploy (internet)

Guia completo (Vercel + Render + Supabase Free): veja **[DEPLOY.md](./DEPLOY.md)**.

```bash
pnpm build:packages
pnpm build:api:prod
pnpm build:web:prod
```

### Migrations

1–9: core → engagement  
10. `20260723_0010_analytics.sql`

```bash
cd ../cloud/api
python -m scripts.apply_sql_supabase ../../platform/supabase/migrations/20260723_0010_analytics.sql
```

### Observabilidade

```bash
cd infrastructure/monitoring
docker compose up -d
```

## Analytics API

| Área | Paths | Permissão |
|------|-------|-----------|
| Dashboard | `GET /analytics/dashboard`, `GET /analytics/kpis` | analytics.read |
| Executivo | `GET /executive` | executive.read |
| Churn / Predições | `GET /analytics/churn`, `GET/POST /analytics/predictions` | predictions.* |
| Warehouse | `POST /analytics/warehouse/sync` | analytics.manage |
| Reports | `GET/POST /reports`, `GET /reports/:id`, schedules | reports.* |
| Exports | `GET/POST /exports` | reports.export |
| IA BI | `POST /ai/insights` | ai.insights |

Web: `/app/analytics` (+ executive, reports, predictions, ai).

Worker: `analytics`, `predictions`, `warehouse`, `exports` (+ `reports` existente).

## Data Warehouse

Schema `analytics`: `fact_checkins`, `fact_revenue`, `fact_workouts`, `fact_sales`.  
ETL leve via worker outbox `analytics.warehouse.*` (CDC completo = evolução).

## Branding & feature flags (M-1+)

- **Produção:** https://movvoerp.com.br · API https://api.movvoerp.com.br
- Design tokens: `@movvo/theme` → `DesignTokens` (spacing, motion, icons, charts, zIndex).
- Brand book: `Documentacao/MOVVO_BRAND_BOOK.md`
- `GET /api/v1/branding` — produto Movvo (+ tenant via `X-Company-Id`)
- `GET /api/v1/platform/features` — flags comerciais (`inventory`, `crm`, `ai`, `bi`, `pdv`, `marketplace`, `whiteLabel`, `mobile`)
- Override: `MOVVO_FF_INVENTORY=0`, `MOVVO_FF_WHITE_LABEL=false`, etc.
- Versão produto: `0.7.0-beta` · Build `2026.08` (footer / `MOVVO_PRODUCT`)
- Deploy: ver [DEPLOY.md](./DEPLOY.md)
- **Landing M-2:** https://movvoerp.com.br — ver [`Documentacao/MOVVO_LANDING_M2.md`](../Documentacao/MOVVO_LANDING_M2.md)
