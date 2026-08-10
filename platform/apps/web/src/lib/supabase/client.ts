import { createBrowserClient } from '@supabase/ssr';
import { isSecureCookieContext } from '@/lib/auth/cookie-options';

/**
 * Browser client for non-auth utilities only.
 * Session cookies are HttpOnly and managed by server routes + middleware —
 * do not use this client to persist login tokens.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
    {
      cookieOptions: {
        path: '/',
        sameSite: 'lax',
        secure: isSecureCookieContext(),
      },
    },
  );
}
