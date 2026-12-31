# Movvo ERP (Athena Gym)

ERP SaaS para academias. O produto ativo fica em `platform/` (monorepo pnpm). `cloud/api` (FastAPI) está
congelado, e `erp/` é o legado em Excel/VBA. Responda e escreva textos de interface em português do Brasil.

## Estrutura

- `platform/apps/web`: Next.js, porta 3000
- `platform/apps/api`: NestJS, porta 3001, prefixo `/api/v1`
- `platform/apps/worker`: filas BullMQ (exige Redis)
- `platform/packages/*`: código compartilhado (`@movvo/shared`, `@movvo/ui`, ...)
- `platform/supabase/migrations`: schema do banco

## Comandos (dentro de `platform/`)

```bash
pnpm install
pnpm dev              # API + web; compila packages/* antes
pnpm build:packages   # necessário antes de lint e build em um clone novo
pnpm test:api
pnpm lint
pnpm --filter @movvo/web build
```

Exige Node 22 ou superior.

## Regras

As regras por assunto ficam em `.claude/rules/`. A mais importante: **o `.env` local aponta para o banco de
produção** (ver `banco-de-dados.md`).
