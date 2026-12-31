'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@movvo/ui';
import { apiResetPassword } from '@/services/api';
import { useToast } from '@/components/ui/Toast';

export function ForgotPasswordForm() {
  const { push } = useToast();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      await apiResetPassword(normalizedEmail);
      push('Se o e-mail tiver uma conta ativa, enviamos um código de 6 dígitos.');
      router.push(`/ativar-conta?motivo=senha&email=${encodeURIComponent(normalizedEmail)}`);
    } catch (err) {
      push(err instanceof Error ? err.message : 'Não foi possível enviar o código', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full max-w-sm flex-col gap-3">
      <label className="text-sm font-medium text-[var(--muted)]">
        E-mail
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="movvo-input mt-1"
          data-testid="forgot-email"
        />
      </label>
      <Button type="submit" disabled={loading} className="w-full">
        {loading ? 'Enviando…' : 'Enviar código'}
      </Button>
      <Link href="/login" className="movvo-link text-center text-sm text-[var(--gold)]">
        Voltar ao login
      </Link>
    </form>
  );
}
