'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthNav } from '@/components/auth/AuthNavProvider';
import {
  isReceptionBlockedPath,
  isReceptionOnly,
  RECEPTION_HOME,
} from '@/config/navAccess';

/** Keeps reception away from dashboard / finance / BI surfaces. */
export function ReceptionRouteGuard() {
  const pathname = usePathname() || '/app';
  const router = useRouter();
  const { loading, auth } = useAuthNav();
  const receptionOnly = isReceptionOnly(auth.roles);

  useEffect(() => {
    if (loading || !receptionOnly) return;
    if (isReceptionBlockedPath(pathname)) {
      router.replace(RECEPTION_HOME);
    }
  }, [loading, receptionOnly, pathname, router]);

  return null;
}
