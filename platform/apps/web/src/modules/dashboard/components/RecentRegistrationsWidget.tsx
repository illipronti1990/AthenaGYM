'use client';

import Link from 'next/link';
import type { DashboardRecentRegistration, DashboardRecentRegistrations } from '@movvo/shared';
import { EmptyState } from '@movvo/ui';
import { GraduationCap, Headset, UserPlus, Users } from 'lucide-react';

function formatWhen(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function Column({
  title,
  icon: Icon,
  tone,
  items,
  emptyTitle,
  emptyHref,
  emptyAction,
}: {
  title: string;
  icon: typeof Users;
  tone: string;
  items: DashboardRecentRegistration[];
  emptyTitle: string;
  emptyHref: string;
  emptyAction: string;
}) {
  return (
    <div className="min-w-0">
      <h4 className={`mb-3 inline-flex items-center gap-2 text-sm font-semibold ${tone}`}>
        <Icon size={16} /> {title}
      </h4>
      {items.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description="Os novos cadastros aparecem aqui."
          action={
            <Link href={emptyHref} className="movvo-btn movvo-btn-secondary movvo-btn-sm">
              {emptyAction}
            </Link>
          }
        />
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {items.map((row) => {
            const body = (
              <div className="flex items-start justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--text)]">{row.fullName}</p>
                  <p className="truncate text-xs text-[var(--muted)]">{row.email || 'Sem e-mail'}</p>
                </div>
                <time className="shrink-0 text-[11px] text-[var(--muted)]" dateTime={row.createdAt}>
                  {formatWhen(row.createdAt)}
                </time>
              </div>
            );
            return (
              <li key={`${row.kind}-${row.id}`}>
                {row.href ? (
                  <Link href={row.href} className="block no-underline hover:opacity-90">
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function RecentRegistrationsWidget({
  data,
}: {
  data: DashboardRecentRegistrations;
}) {
  return (
    <section className="movvo-card" data-testid="recent-registrations">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="movvo-h3 inline-flex items-center gap-2 text-[var(--gold)]">
          <UserPlus size={18} /> Últimos cadastros
        </h3>
        <p className="text-xs text-[var(--muted)]">Alunos, professores e recepção com e-mail</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Column
          title="Alunos"
          icon={GraduationCap}
          tone="text-sky-400"
          items={data.students}
          emptyTitle="Nenhum aluno recente"
          emptyHref="/app/alunos/novo"
          emptyAction="Novo aluno"
        />
        <Column
          title="Professores"
          icon={Users}
          tone="text-violet-400"
          items={data.trainers}
          emptyTitle="Nenhum professor recente"
          emptyHref="/app/trainers"
          emptyAction="Ver professores"
        />
        <Column
          title="Recepção"
          icon={Headset}
          tone="text-orange-400"
          items={data.reception}
          emptyTitle="Nenhuma recepção recente"
          emptyHref="/app/users"
          emptyAction="Ver usuários"
        />
      </div>
    </section>
  );
}
