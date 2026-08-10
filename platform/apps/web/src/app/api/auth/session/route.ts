import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { DEV_TOKEN_COOKIE } from '@/lib/auth/constants';
import { authCookieOptions } from '@/lib/auth/cookie-options';

type CookieToSet = { name: string; value: string; options?: Record<string, unknown> };

/** Soft keep-alive: refreshes Supabase session cookies (HttpOnly) while the tab is open. */
export async function GET() {
  const cookieStore = await cookies();
  const response = NextResponse.json({ ok: true });

  if (process.env.NEXT_PUBLIC_DEV_AUTH === 'true') {
    const hasDev = Boolean(cookieStore.get(DEV_TOKEN_COOKIE)?.value);
    return NextResponse.json({ ok: hasDev, mode: 'dev' });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!supabaseUrl || !anonKey) {
    return NextResponse.json({ ok: false }, { status: 503 });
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

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return NextResponse.json({ ok: Boolean(user) }, { status: user ? 200 : 401 });
}
