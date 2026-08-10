'use client';

import { Spinner } from '@movvo/ui';

export function BrandLoader({ label = 'Carregando Movvo…' }: { label?: string }) {
  return (
    <div className="movvo-login-loader" role="status" aria-live="polite" data-testid="brand-loader">
      <Spinner size={36} label={label} />
      <span className="movvo-login-loader-label">{label}</span>
    </div>
  );
}
