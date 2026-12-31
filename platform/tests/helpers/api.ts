import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { E2E_EMAIL, E2E_PASSWORD, E2E_STUDENT_EMAIL, E2E_TRAINER_EMAIL } from './e2eEnv';

export const WEB = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
export const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export const PROFILES = {
  admin: E2E_EMAIL,
  professor: E2E_TRAINER_EMAIL,
  aluno: E2E_STUDENT_EMAIL,
} as const;

const tokens = new Map<string, string>();

export async function authHeaders(request: APIRequestContext, email: string = E2E_EMAIL) {
  if (!tokens.has(email)) {
    const res = await request.post(`${API}/auth/dev-login`, {
      data: { email, password: E2E_PASSWORD },
    });
    expect(res.ok(), `dev-login ${email}: ${res.status()}`).toBe(true);
    tokens.set(email, (await res.json()).accessToken);
  }
  return { Authorization: `Bearer ${tokens.get(email)}` };
}

export async function loginOnSite(page: Page, email: string, password: string = E2E_PASSWORD) {
  const res = await page.request.post(`${WEB}/api/auth/login`, { data: { email, password } });
  expect(res.ok(), `login ${email}: ${res.status()}`).toBe(true);
}

/** Refuses to write unless both servers are local. Production must only get read-only checks. */
export function assertLocalTarget() {
  for (const url of [WEB, API]) {
    const host = new URL(url).hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') {
      throw new Error(`Este teste grava dados e só roda em ambiente local (alvo: ${url})`);
    }
  }
}
