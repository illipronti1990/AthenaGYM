import { Suspense } from 'react';
import { LogoMovvo } from '@/app/login/LogoMovvo';
import { ActivateAccountForm } from '@/modules/auth/ActivateAccountForm';
import { PRODUCT_NAME, PRODUCT_SLOGAN } from '@/app/login/constants';
import '../login/login.css';

export default async function ActivateAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ motivo?: string }>;
}) {
  const isReset = (await searchParams).motivo === 'senha';

  return (
    <main className="movvo-login-page" style={{ gridTemplateColumns: '1fr' }}>
      <div className="movvo-login-panel" style={{ minHeight: '100vh' }}>
        <section className="movvo-login-card">
          <div className="movvo-login-card-head">
            <LogoMovvo tone="mark" size="mark" />
            <h1 id="activate-title" style={{ marginTop: 14, fontSize: '1.35rem', fontWeight: 700 }}>
              {isReset ? 'Criar nova senha' : 'Ativar conta'}
            </h1>
            <p>
              {PRODUCT_NAME} · {PRODUCT_SLOGAN}
            </p>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Digite o código de 6 dígitos enviado por e-mail e escolha sua senha. O código
              expira em 15 minutos.
            </p>
          </div>
          <Suspense fallback={<p className="text-sm text-[var(--muted)]">Carregando…</p>}>
            <ActivateAccountForm />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
