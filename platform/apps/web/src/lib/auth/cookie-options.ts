/** Secure cookies on HTTPS / Vercel prod; allow plain HTTP only on local dev. */
export function isSecureCookieContext(): boolean {
  if (process.env.VERCEL === '1') return true;
  if (process.env.NODE_ENV === 'production') return true;
  return false;
}

type CookieOptionInput = Record<string, unknown>;

/**
 * Auth session cookies: HttpOnly (XSS), Secure (HTTPS), SameSite=Lax (CSRF básico).
 * Always overrides weaker flags from upstream SDKs (e.g. @supabase/ssr).
 */
export function authCookieOptions(overrides: CookieOptionInput = {}): CookieOptionInput {
  const rest = { ...overrides };
  delete rest.httpOnly;
  delete rest.secure;
  delete rest.sameSite;
  return {
    ...rest,
    path: typeof rest.path === 'string' ? rest.path : '/',
    httpOnly: true,
    secure: isSecureCookieContext(),
    sameSite: 'lax',
  };
}

export function clearAuthCookieOptions(): CookieOptionInput {
  return authCookieOptions({ maxAge: 0 });
}
