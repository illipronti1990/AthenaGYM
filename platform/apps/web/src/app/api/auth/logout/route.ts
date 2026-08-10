import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { DEV_TOKEN_COOKIE } from '@/lib/auth/constants';
import { authCookieOptions, clearAuthCookieOptions } from '@/lib/auth/cookie-options';

type CookieToSet = { name: string; value: string; options?: Record<string, unknown> };

export async function POST() {
  const cookieStore = await cookies();
  const response = NextResponse.json({ ok: true });

  response.cookies.set(DEV_TOKEN_COOKIE, '', clearAuthCookieOptions());

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!supabaseUrl || !anonKey) {
    return response;
  }

  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, authCookieOptions(options));
        });
      },
    },
  });

  try {
    await supabase.auth.signOut();
  } catch {
    /* session may already be gone */
  }

  return response;
}
