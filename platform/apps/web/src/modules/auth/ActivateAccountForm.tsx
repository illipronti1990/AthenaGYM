'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@movvo/ui';
import { apiResendAccessCode, apiVerifyAccessCode } from '@/services/api';
import { useToast } from '@/components/ui/Toast';

export function ActivateAccountForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { push } = useToast();
  const [email, setEmail] = useState(params.get('email') || '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      push('As senhas não coincidem', 'error');
      return;
    }
    setLoading(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      await apiVerifyAccessCode({
        email: normalizedEmail,
        code: code.trim(),
        password,
      });
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      const loginRes = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail, password }),
      });
      if (!loginRes.ok) {
        push('Senha criada. Faça login com a nova senha.');
        router.push('/login');
        return;
      }
      push('Senha criada. Bem-vindo ao Movvo.');
      router.push('/app');
      router.refresh();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Código inválido', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function onResend() {
    if (!email.trim()) {
      push('Informe o e-mail para reenviar o código', 'error');
      return;
    }
    setResending(true);
    try {
      await apiResendAccessCode(email.trim().toLowerCase());
      push('Se o e-mail tiver uma conta ativa, enviamos um código. Aguarde 1 minuto antes de pedir outro.');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Falha ao reenviar', 'error');
    } finally {
      setResending(false);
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
          data-testid="activate-email"
        />
      </label>
      <label className="text-sm font-medium text-[var(--muted)]">
        Código de 6 dígitos
        <input
          required
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="movvo-input mt-1 tracking-[0.4em] text-center text-lg"
          data-testid="activate-code"
        />
      </label>
      <label className="text-sm font-medium text-[var(--muted)]">
        Nova senha
        <input
          type="password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="movvo-input mt-1"
          data-testid="activate-password"
        />
      </label>
      <label className="text-sm font-medium text-[var(--muted)]">
        Confirmar senha
        <input
          type="password"
          required
          minLength={8}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="movvo-input mt-1"
          data-testid="activate-password-confirm"
        />
      </label>
      <Button type="submit" disabled={loading} className="w-full" data-testid="activate-submit">
        {loading ? 'Salvando…' : 'Criar senha e continuar'}
      </Button>
      <button
        type="button"
        className="movvo-link text-center text-sm text-[var(--gold)]"
        onClick={() => void onResend()}
        disabled={resending}
        data-testid="activate-resend"
      >
        {resending ? 'Reenviando…' : 'Reenviar código'}
      </button>
      <Link href="/login" className="movvo-link text-center text-sm text-[var(--gold)]">
        Voltar ao login
      </Link>
    </form>
  );
}
