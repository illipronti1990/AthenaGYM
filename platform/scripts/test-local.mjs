#!/usr/bin/env node
/**
 * Testa tudo em um ambiente descartável, sem tocar na produção: cria um Supabase local no Docker, recria o
 * banco, compila API e site apontando para ele e roda a suíte completa do Playwright.
 *
 * Uso: pnpm test:local [filtros do Playwright]   Requisito: Docker aberto.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT = 'movvo-e2e';
const workdir = path.join(root, '.local', PROJECT);
const DB = `supabase_db_${PROJECT}`;
const WEB = 'http://localhost:3100';
const API = 'http://localhost:3101/api/v1';
const SUPABASE = 'npx -y supabase@latest';
const UNUSED = 'studio,logflare,vector,edge-runtime,imgproxy,realtime,postgres-meta';

const step = (text) => console.log(`\n▶ ${text}`);
const stop = (text) => {
  console.error(`\n✖ ${text}`);
  process.exit(1);
};

/** Runs a fixed command line; none of them includes user input. */
function sh(command, { cwd = root, env, quiet = false } = {}) {
  const r = spawnSync(command, {
    cwd,
    shell: true,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    stdio: quiet ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'inherit', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) stop(`Falhou: ${command}\n${quiet ? r.stderr || r.stdout : ''}`);
  return r.stdout || '';
}

function sql(text, name) {
  const r = spawnSync(
    'docker',
    ['exec', '-i', DB, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-1', '-q', '-f', '-'],
    { input: text, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (r.status !== 0) stop(`SQL falhou em ${name}:\n${r.stderr}`);
}

function sqlFiles(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => path.join(dir, f));
}

if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) {
  stop('O Docker não está rodando. Abra o Docker Desktop e tente de novo.');
}

step('Iniciando o Supabase local (na primeira vez baixa as imagens)');
if (!existsSync(path.join(workdir, 'supabase'))) {
  mkdirSync(workdir, { recursive: true });
  sh(`${SUPABASE} init --force`, { cwd: workdir, quiet: true });
}
sh(`${SUPABASE} start -x ${UNUSED}`, { cwd: workdir, quiet: true });
const keys = Object.fromEntries(
  [...sh(`${SUPABASE} status -o env`, { cwd: workdir, quiet: true }).matchAll(/^(\w+)="?([^"\r\n]*)"?/gm)].map(
    (m) => [m[1], m[2]],
  ),
);
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(keys.API_URL || '')) {
  stop('O endereço do banco não é local. Parei para não tocar em outro ambiente.');
}

step('Recriando o banco do zero');
const roles = 'postgres, anon, authenticated, service_role';
sql(
  `drop schema if exists public cascade; create schema public; drop schema if exists analytics cascade;
   delete from auth.users;
   grant all on schema public to ${roles};
   ${['tables', 'sequences', 'functions'].map((k) => `alter default privileges in schema public grant all on ${k} to ${roles};`).join('\n')}`,
  'limpeza',
);
for (const file of [
  ...sqlFiles(path.join(root, '../cloud/api/sql')),
  ...sqlFiles(path.join(root, 'supabase/migrations')),
]) {
  sql(readFileSync(file, 'utf8'), path.basename(file));
}
sql("notify pgrst, 'reload schema';", 'reload');

step('Compilando API e site para o ambiente de teste');
const webEnv = {
  NEXT_PUBLIC_SUPABASE_URL: keys.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: keys.ANON_KEY,
  NEXT_PUBLIC_API_URL: API,
  NEXT_PUBLIC_DEV_AUTH: 'true',
};
sh('pnpm build:packages', { quiet: true });
sh('pnpm --filter @movvo/api build', { quiet: true });
sh('pnpm --filter @movvo/web build', { env: webEnv, quiet: true });

step('Subindo API e site');
const inherited = Object.fromEntries(
  ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'HOME', 'USERPROFILE'].flatMap((k) =>
    process.env[k] ? [[k, process.env[k]]] : [],
  ),
);
// Clean environment and a folder without .env: no production key or email key can leak in.
const api = spawn(process.execPath, [path.join(root, 'apps/api/dist/main.js')], {
  cwd: workdir,
  stdio: 'ignore',
  env: {
    ...inherited,
    PORT: '3101',
    SUPABASE_URL: keys.API_URL,
    SUPABASE_ANON_KEY: keys.ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: keys.SERVICE_ROLE_KEY,
    CORS_ORIGINS: WEB,
    APP_PUBLIC_URL: WEB,
    DEV_AUTH_ENABLED: 'true',
    DEV_JWT_SECRET: 'local-e2e-secret-local-e2e-secret',
    QR_SIGNING_SECRET: 'local-e2e-qr',
    FINANCE_WEBHOOK_SECRET: 'local-e2e-finance',
    SECRETS_ENCRYPTION_KEY: 'local-e2e-encryption',
  },
});
const web = spawn(
  process.execPath,
  [path.join(root, 'apps/web/node_modules/next/dist/bin/next'), 'start', '--port', '3100'],
  { cwd: path.join(root, 'apps/web'), stdio: 'ignore', env: { ...process.env, ...webEnv } },
);
const shutdown = () => {
  api.kill();
  web.kill();
};
process.on('exit', shutdown);
process.on('SIGINT', () => process.exit(130));

const deadline = Date.now() + 90_000;
for (;;) {
  if (api.exitCode !== null) stop('A API não iniciou. A porta 3101 está livre?');
  if (web.exitCode !== null) stop('O site não iniciou. A porta 3100 está livre?');
  try {
    const health = await (await fetch(`${API}/health`)).json();
    if (health.checks.database.status === 'ok' && (await fetch(`${WEB}/login`)).ok) break;
  } catch {
    /* still starting */
  }
  if (Date.now() > deadline) stop('API ou site não responderam em 90 segundos.');
  await new Promise((r) => setTimeout(r, 1000));
}

step('Rodando os testes');
const cli = path.join(root, 'node_modules/@playwright/test/cli.js');
const tests = spawnSync(process.execPath, [cli, 'test', '--workers=3', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, PLAYWRIGHT_BASE_URL: WEB, NEXT_PUBLIC_API_URL: API },
});
console.log(
  `\nO banco de teste continua ligado. Para desligar:\n  cd "${workdir}" && npx supabase stop\n`,
);
process.exit(tests.status ?? 1);
