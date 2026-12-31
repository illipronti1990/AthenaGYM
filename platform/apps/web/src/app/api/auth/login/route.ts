import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { DEV_TOKEN_COOKIE } from '@/lib/auth/constants';
import { authCookieOptions } from '@/lib/auth/cookie-options';

type CookieToSet = { name: string; value: string; options?: Record<string, unknown> };

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const DEV_AUTH = process.env.NEXT_PUBLIC_DEV_AUTH === 'true';
const DEV_MAX_AGE = 12 * 60 * 60;

export async function POST(request: Request) {
  let email = '';
  let password = '';
  try {
    const body = (await request.json()) as { email?: string; password?: string };
    email = (body.email || '').trim();
    password = body.password || '';
  } catch {
    return NextResponse.json({ message: 'Payload inválido' }, { status: 400 });
  }

  if (!email || !password) {
    return NextResponse.json({ message: 'Email e senha obrigatórios' }, { status: 400 });
  }

  if (DEV_AUTH) {
    const res = await fetch(`${API_URL}/auth/dev-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      cache: 'no-store',
    });
    const payload = (await res.json().catch(() => ({}))) as {
      accessToken?: string;
      message?: string | string[];
      statusCode?: number;
    };
    if (res.status === 403) {
      const raw = payload.message;
      const message = Array.isArray(raw) ? raw[0] : raw;
      return NextResponse.json(
        {
          message: message || 'Use o código enviado por e-mail para criar sua senha.',
          code: 'MUST_SET_PASSWORD',
        },
        { status: 403 },
      );
    }
    if (!res.ok || !payload.accessToken) {
      return NextResponse.json(
        { message: 'Email ou senha inválidos.' },
        { status: 401 },
      );
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set(
      DEV_TOKEN_COOKIE,
      payload.accessToken,
      authCookieOptions({ maxAge: DEV_MAX_AGE }),
    );
    return response;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!supabaseUrl || !anonKey) {
    return NextResponse.json({ message: 'Auth não configurado' }, { status: 503 });
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, authCookieOptions(options));
        });
      },
    },
  });

  await supabase.auth.signOut();
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error?.code === 'invalid_credentials') {
    return NextResponse.json({ message: 'Email ou senha inválidos.' }, { status: 401 });
  }
  if (error) {
    // Rate limit or outage: never report it as a wrong password.
    return NextResponse.json(
      {
        message:
          'O serviço de login está limitado ou indisponível. Sua senha pode estar certa: aguarde alguns minutos e tente de novo.',
        code: 'LOGIN_UNAVAILABLE',
      },
      { status: 503 },
    );
  }

  const { data: sessionData } = await supabase.auth.getUser();
  const userId = sessionData.user?.id;
  if (userId) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('must_set_password')
      .eq('id', userId)
      .maybeSingle();
    if (profile?.must_set_password) {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          message: 'Use o código enviado por e-mail para criar sua senha.',
          code: 'MUST_SET_PASSWORD',
        },
        { status: 403 },
      );
    }
  }

  return NextResponse.json({ ok: true });
}
