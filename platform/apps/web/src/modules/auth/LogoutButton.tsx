'use client';

import { useRouter } from 'next/navigation';
import { logoutSession } from '@/lib/auth/session-client';

export function LogoutButton() {
  const router = useRouter();
  async function logout() {
    await logoutSession();
    router.push('/login');
    router.refresh();
  }
  return (
    <button
      type="button"
      onClick={logout}
      className="rounded-[10px] bg-[var(--primary)] px-3 py-1.5 text-sm font-medium text-white transition hover:bg-[var(--primary-hover)]"
    >
      Sair
    </button>
  );
}
