'use client';

import { Spinner } from '@movvo/ui';

/** Canonical inline loading block with spinner icon until content is ready. */
export function LoadingBlock({
  label = 'Carregando…',
  className = '',
  size = 28,
}: {
  label?: string;
  className?: string;
  size?: number;
}) {
  return (
    <div
      className={`movvo-loading-block ${className}`.trim()}
      role="status"
      aria-live="polite"
      data-testid="loading-block"
    >
      <Spinner size={size} label={label} />
      <span className="movvo-loading-block-label">{label}</span>
    </div>
  );
}
