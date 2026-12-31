'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ProgressSummary, Workout, WorkoutExercise } from '@movvo/shared';
import { MinhaEvolucao } from '@/modules/treinos/evolucao/MinhaEvolucao';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

type PortalMe = {
  student: {
    id: string;
    fullName: string;
    email: string | null;
    registrationNumber: string;
    status: string;
    planName: string | null;
  };
  progress: ProgressSummary;
  workouts: Workout[];
};

async function fetchPortalMe(token: string): Promise<PortalMe> {
  const res = await fetch(`${API_URL}/portal/me`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json() as Promise<PortalMe>;
}

export function PortalHome({ accessToken }: { accessToken: string }) {
  const [data, setData] = useState<PortalMe | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPortalMe(accessToken)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'erro'));
  }, [accessToken]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!data) return <p className="text-sm text-[var(--muted)]">Carregando seu portal…</p>;

  return (
    <div className="space-y-6" data-testid="student-portal">
      <div className="rounded border border-[var(--border)] p-4">
        <h2 className="text-xl font-semibold">{data.student.fullName}</h2>
        <p className="text-sm text-[var(--muted)]">
          Matrícula {data.student.registrationNumber} · {data.student.planName || 'Sem plano'} ·{' '}
          {data.student.status}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/app/portal/treinos" className="movvo-chip-nav">
            Meus treinos
          </Link>
          <Link href="/app/portal/evolucao" className="movvo-chip-nav">
            Minha evolução
          </Link>
          <Link href="/app/profile" className="movvo-chip-nav">
            Meu perfil
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 text-sm">
        <div className="rounded border border-[var(--border)] p-3">
          <div className="text-xs text-[var(--muted)]">Treino ativo</div>
          <div className="font-medium">{data.progress.activeWorkout?.name || 'Nenhum'}</div>
        </div>
        <div className="rounded border border-[var(--border)] p-3">
          <div className="text-xs text-[var(--muted)]">Próxima avaliação</div>
          <div className="font-medium">{data.progress.nextAssessmentDue || '—'}</div>
        </div>
        <div className="rounded border border-[var(--border)] p-3">
          <div className="text-xs text-[var(--muted)]">Último check-in</div>
          <div className="font-medium">
            {data.progress.lastCheckinAt
              ? new Date(data.progress.lastCheckinAt).toLocaleString('pt-BR')
              : '—'}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PortalTreinos({ accessToken }: { accessToken: string }) {
  const [data, setData] = useState<PortalMe | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPortalMe(accessToken)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'erro'));
  }, [accessToken]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!data) return <p className="text-sm text-[var(--muted)]">Carregando…</p>;

  const workouts = data.workouts.filter(
    (w) => w.status === 'published' || w.status === 'completed' || Boolean(w.publishedAt),
  );

  return (
    <div className="space-y-4" data-testid="portal-treinos">
      {workouts.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">Nenhum treino publicado ainda.</p>
      ) : (
        workouts.map((w) => <PortalWorkoutCard key={w.id} workout={w} />)
      )}
    </div>
  );
}

function portalWorkoutStatus(w: Workout) {
  if (w.status === 'completed') return 'Concluído';
  if (w.status === 'published' || w.publishedAt) return 'Publicado';
  if (w.status === 'archived') return 'Arquivado';
  return 'Rascunho';
}

function exerciseLabel(ex: WorkoutExercise) {
  return ex.exerciseName || ex.exercise?.name || 'Exercício';
}

function PortalWorkoutCard({ workout }: { workout: Workout }) {
  const rows = [...(workout.exercises || [])].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <article
      className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-4"
      data-testid={`portal-workout-${workout.id}`}
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-[var(--text)]">{workout.name}</h3>
        <span className="text-xs text-[var(--muted)]">{portalWorkoutStatus(workout)}</span>
      </div>
      {workout.objective ? (
        <p className="mb-3 text-xs text-[var(--muted)]">{workout.objective}</p>
      ) : null}
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">Nenhum exercício nesta ficha.</p>
      ) : (
        <ol className="space-y-2">
          {rows.map((ex, i) => (
            <li
              key={ex.id}
              className="flex flex-wrap items-baseline justify-between gap-2 rounded-[8px] border border-[var(--border)] px-3 py-2 text-sm"
            >
              <span className="font-medium text-[var(--text)]">
                {i + 1}. {exerciseLabel(ex)}
                {ex.dayLabel ? (
                  <span className="ml-2 text-xs font-normal text-[var(--muted)]">Dia {ex.dayLabel}</span>
                ) : null}
              </span>
              <span className="text-xs text-[var(--muted)]">
                {ex.sets}×{ex.repetitions}
                {ex.load ? ` · ${ex.load}` : ''}
                {ex.restSeconds ? ` · descanso ${ex.restSeconds}s` : ''}
                {ex.rpe != null ? ` · RPE ${ex.rpe}` : ''}
              </span>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

export function PortalEvolucao({ accessToken }: { accessToken: string }) {
  const [studentId, setStudentId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPortalMe(accessToken)
      .then((d) => setStudentId(d.student.id))
      .catch((e) => setError(e instanceof Error ? e.message : 'erro'));
  }, [accessToken]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!studentId) return <p className="text-sm text-[var(--muted)]">Carregando…</p>;
  return <MinhaEvolucao accessToken={accessToken} studentId={studentId} />;
}
