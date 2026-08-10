'use client';

import { LoadingBlock } from '@/components/ux/LoadingBlock';

/** Shared dynamic() / Suspense fallback with spinner. */
export function RouteLoading({ label = 'Carregando…' }: { label?: string }) {
  return <LoadingBlock label={label} className="movvo-loading-block-page" />;
}
