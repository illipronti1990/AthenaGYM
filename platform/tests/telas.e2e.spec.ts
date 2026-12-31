import { readdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { loginOnSite, PROFILES, WEB, assertLocalTarget } from './helpers/api';

const APP_DIR = path.resolve(__dirname, '../apps/web/src/app/app');

/** Every static /app route, straight from the file system, so new screens are covered automatically. */
function routes(dir = APP_DIR, base = '/app'): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isFile()) return e.name === 'page.tsx' ? [base] : [];
    if (e.name.startsWith('[') || e.name.startsWith('_')) return [];
    return routes(path.join(dir, e.name), e.name.startsWith('(') ? base : `${base}/${e.name}`);
  });
}

/** 403 is a permission doing its job. The portal answers 404 to staff, who have no student record. */
function isExpected(status: number, url: string) {
  if (status === 403) return true;
  if (status === 404 && /\/portal\//.test(url)) return true;
  return status === 503 && /\/health\//.test(url); // Redis and the worker are optional locally
}

test.beforeAll(assertLocalTarget);

for (const [profile, email] of Object.entries(PROFILES)) {
  test(`todas as telas abrem sem erro: ${profile}`, async ({ page }) => {
    test.setTimeout(300_000);
    const problems: string[] = [];
    let current = '';
    page.on('pageerror', (e) => problems.push(`${current}: ${e.message.slice(0, 200)}`));
    page.on('response', (r) => {
      if (/\/api\//.test(r.url()) && r.status() >= 400 && !isExpected(r.status(), r.url())) {
        problems.push(`${current}: ${r.request().method()} ${new URL(r.url()).pathname} ${r.status()}`);
      }
    });
    await loginOnSite(page, email);
    for (const route of routes()) {
      current = route;
      const res = await page.goto(`${WEB}${route}`, { waitUntil: 'load' });
      await page.waitForLoadState('networkidle', { timeout: 2_000 }).catch(() => undefined);
      if (res && res.status() >= 500) problems.push(`${route}: HTTP ${res.status()}`);
      if (/\/login/.test(page.url())) problems.push(`${route}: caiu no login`);
      const text = await page.locator('body').innerText();
      if (/algo deu errado|application error|unhandled/i.test(text)) {
        problems.push(`${route}: tela de erro`);
      }
    }
    expect([...new Set(problems)]).toEqual([]);
  });
}
