'use client';

import { FormEvent, useEffect, useState } from 'react';
import type { Role, UserListItem } from '@movvo/shared';
import { Button, formatPhoneMask } from '@movvo/ui';
import { apiInviteUser, apiIssueAccessCode, apiListRoles, apiListUsers } from '@/services/api';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';

export function UsersPanel({ accessToken }: { accessToken: string }) {
  const { push } = useToast();
  const [users, setUsers] = useState<UserListItem[] | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [roleId, setRoleId] = useState('');
  const [inviteSent, setInviteSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendingEmail, setResendingEmail] = useState<string | null>(null);

  async function load() {
    setUsers(null);
    try {
      const [u, r] = await Promise.all([
        apiListUsers(accessToken),
        apiListRoles(accessToken),
      ]);
      setUsers(u);
      setRoles(r);
      if (!roleId && r[0]) setRoleId(r.find((x) => x.slug === 'admin')?.id || r[0].id);
    } catch (err) {
      push(err instanceof Error ? err.message : 'Falha ao listar', 'error');
      setUsers([]);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  async function onInvite(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setInviteSent(false);
    try {
      const res = await apiInviteUser(accessToken, {
        email,
        fullName,
        phone,
        roleId,
      });
      setInviteSent(Boolean(res.accessCodeSent) || !res.temporaryPassword);
      push(
        res.temporaryPassword
          ? `Usuário criado. Senha DEV: ${res.temporaryPassword}${res.debugCode ? ` · código ${res.debugCode}` : ''}`
          : 'Código de acesso enviado para o e-mail. Expira em 15 minutos.',
      );
      setEmail('');
      setFullName('');
      setPhone('');
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Falha no convite', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function onResend(targetEmail: string) {
    setResendingEmail(targetEmail);
    try {
      await apiIssueAccessCode(accessToken, targetEmail);
      push('Novo código enviado para o e-mail. Expira em 15 minutos.');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Falha ao reenviar código', 'error');
    } finally {
      setResendingEmail(null);
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <h2 className="movvo-title mb-3 text-lg">Usuários</h2>
        {!users ? (
          <TableSkeleton />
        ) : (
          <div className="movvo-list overflow-x-auto">
            <table className="movvo-table" data-testid="users-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Email</th>
                  <th>Cargo</th>
                  <th>Unidade</th>
                  <th>Status</th>
                  <th>Último acesso</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>{u.fullName || '—'}</td>
                    <td>{u.email || '—'}</td>
                    <td>{u.roles.join(', ') || '—'}</td>
                    <td>{u.unitIds.length || '—'}</td>
                    <td>{u.status}</td>
                    <td>
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('pt-BR') : '—'}
                    </td>
                    <td>
                      {u.email ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={resendingEmail === u.email}
                          onClick={() => void onResend(u.email as string)}
                        >
                          {resendingEmail === u.email ? 'Enviando…' : 'Reenviar código'}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="movvo-title mb-3 text-lg">Novo usuário</h2>
        <form onSubmit={onInvite} className="grid max-w-xl gap-3 sm:grid-cols-2">
          <input
            required
            type="email"
            placeholder="E-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="movvo-input"
          />
          <input
            placeholder="Nome"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="movvo-input"
          />
          <input
            placeholder="(11) 91234-4567"
            inputMode="tel"
            autoComplete="tel"
            maxLength={15}
            value={phone}
            onChange={(e) => setPhone(formatPhoneMask(e.target.value))}
            className="movvo-input"
          />
          <select
            required
            value={roleId}
            onChange={(e) => setRoleId(e.target.value)}
            className="movvo-input"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <Button type="submit" disabled={loading || !roleId} className="sm:col-span-2">
            {loading ? 'Salvando…' : 'Criar usuário'}
          </Button>
        </form>
        {inviteSent ? (
          <p className="mt-3 rounded-[10px] border border-[var(--gold)] bg-[rgba(212,175,55,0.1)] p-3 text-sm text-[var(--gold)]">
            Código enviado por e-mail. A pessoa acessa /ativar-conta, informa o código e cria a
            própria senha (válido por 15 minutos).
          </p>
        ) : null}
      </section>
    </div>
  );
}
