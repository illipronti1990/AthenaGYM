'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { logoutSession } from '@/lib/auth/session-client';

const IDLE_MS = 30 * 60 * 1000;

export function SessionManager() {
  const router = useRouter();
  const lastActive = useRef(Date.now());

  useEffect(() => {
    const mark = () => {
      lastActive.current = Date.now();
    };
    window.addEventListener('mousemove', mark);
    window.addEventListener('keydown', mark);
    window.addEventListener('click', mark);

    const idleTimer = window.setInterval(async () => {
      if (Date.now() - lastActive.current > IDLE_MS) {
        await logoutSession();
        router.push('/login?reason=timeout');
        router.refresh();
      }
    }, 30_000);

    // Soft refresh of HttpOnly session happens in middleware on navigation.
    const keepAlive = window.setInterval(() => {
      void fetch('/api/auth/session', { method: 'GET', credentials: 'same-origin', cache: 'no-store' });
    }, 4 * 60 * 1000);

    return () => {
      window.removeEventListener('mousemove', mark);
      window.removeEventListener('keydown', mark);
      window.removeEventListener('click', mark);
      window.clearInterval(idleTimer);
      window.clearInterval(keepAlive);
    };
  }, [router]);

  return null;
}
