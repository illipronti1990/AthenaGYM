'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Exercise, Workout } from '@movvo/shared';
import { Button, Card, FormInput, FormRow, FormSelect, Modal } from '@movvo/ui';
import { workoutsApi } from '@/modules/workouts/services/workoutsApi';
import { MuscleGroupMultiSelect } from '@/modules/workouts/components/MuscleGroupMultiSelect';
import {
  DIFFICULTY_OPTIONS,
  difficultyLabel,
  type DifficultyValue,
} from '@/modules/workouts/utils/difficultyLabels';
import { TableSkeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { ContextualActions } from '@/components/ux/ContextualActions';
import { useConfirm } from '@/components/ux/ConfirmProvider';

const STATUS_LABEL: Record<string, string> = {
  draft: 'Rascunho',
  published: 'Publicado',
  archived: 'Arquivado',
  completed: 'Concluído',
};

function normalize(value: string) {
  return value
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function matchesMembers(exercise: Exercise, members: string[]) {
  if (!members.length) return true;
  const hay = normalize(
    [exercise.muscleGroup, exercise.subgroup, ...(exercise.categories || [])].filter(Boolean).join(' '),
  );
  return members.some((m) => {
    const needle = normalize(m);
    return hay.includes(needle) || needle.includes(hay);
  });
}

export function AlunoWorkoutsPanel({
  accessToken,
  studentId,
}: {
  accessToken: string;
  studentId: string;
}) {
  const { push } = useToast();
  const confirm = useConfirm();
  const [items, setItems] = useState<Workout[] | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [name, setName] = useState('Treino A');
  const [members, setMembers] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<DifficultyValue>('beginner');
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [viewing, setViewing] = useState<Workout | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);

  const exerciseNameById = useMemo(
    () => new Map(exercises.map((ex) => [ex.id, ex.name])),
    [exercises],
  );

  const visibleExercises = useMemo(
    () => exercises.filter((ex) => matchesMembers(ex, members)),
    [exercises, members],
  );

  async function load() {
    try {
      const [workouts, exs] = await Promise.all([
        workoutsApi.workouts(accessToken, studentId),
        workoutsApi.exercises(accessToken).catch(() => [] as Exercise[]),
      ]);
      setItems(workouts);
      setExercises(exs);
    } catch (e) {
      push(e instanceof Error ? e.message : 'Falha ao carregar treinos', 'error');
      setItems([]);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, studentId]);

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await workoutsApi.createWorkout(accessToken, {
        studentId,
        name,
        objective: 'hipertrofia',
        daysJson: { difficulty, muscleGroups: members },
        exercises: selected.map((exerciseId, i) => ({
          exerciseId,
          sortOrder: i + 1,
          sets: 3,
          repetitions: '10',
          restSeconds: 60,
        })),
        publish: false,
      });
      push('Treino criado');
      setSelected([]);
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Erro ao criar treino', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function run(action: () => Promise<unknown>, ok: string) {
    try {
      await action();
      push(ok);
      await load();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Falha na ação', 'error');
    }
  }

  async function onAiSuggest() {
    const hasAiDraft = (items ?? []).some((w) => w.source === 'ai' && w.status === 'draft');
    if (hasAiDraft) {
      const ok = await confirm({
        title: 'Substituir sugestão da IA?',
        message:
          'Já existe um rascunho gerado pela IA. Gerar de novo exclui o rascunho anterior e cria uma nova sugestão.',
        confirmLabel: 'Excluir anterior e gerar',
        danger: true,
      });
      if (!ok) return;
    }
    await run(
      () =>
        workoutsApi.aiSuggest(accessToken, {
          studentId,
          objective: 'hipertrofia',
          weeklyFrequency: 4,
          createDraft: true,
        }),
      'Sugestão de treino gerada',
    );
  }

  async function onDelete(w: Workout) {
    const ok = await confirm({
      title: `Excluir "${w.name}"?`,
      message:
        w.status === 'draft'
          ? 'O rascunho será removido da lista do aluno.'
          : 'O treino será removido da lista do aluno. Essa ação não poderá ser desfeita na tela.',
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    await run(() => workoutsApi.deleteWorkout(accessToken, w.id), 'Treino excluído');
  }

  async function onView(w: Workout) {
    setViewingId(w.id);
    try {
      const full = await workoutsApi.getWorkout(accessToken, w.id);
      setViewing(full);
    } catch (err) {
      push(err instanceof Error ? err.message : 'Falha ao abrir o treino', 'error');
    } finally {
      setViewingId(null);
    }
  }

  if (!items) return <TableSkeleton rows={5} />;

  const hasActive = items.some((w) => w.status === 'published' || w.status === 'draft');

  return (
    <div className="space-y-6" data-testid="student-workouts-panel">
      {!hasActive ? (
        <ContextualActions
          title="Sugestão"
          actions={[
            {
              id: 'create-workout',
              label: 'Criar novo treino',
              onClick: () => {
                document.getElementById('workout-name')?.focus();
              },
              variant: 'primary',
            },
          ]}
        />
      ) : null}
      <Card>
        <h3 className="movvo-title mb-4 text-lg">Novo treino</h3>
        <form onSubmit={onCreate} className="space-y-4">
          <FormRow cols={1}>
            <FormInput
              id="workout-name"
              label="Nome do treino"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Treino A — Superior"
              data-testid="workout-name"
            />
          </FormRow>
          <div>
            <p className="mb-1 text-sm font-medium text-[var(--muted)]">Membros</p>
            <MuscleGroupMultiSelect value={members} onChange={setMembers} />
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-[var(--muted)]">Exercícios</p>
            {exercises.length > 0 ? (
              <ul className="grid max-h-[min(28rem,60vh)] gap-2 overflow-auto rounded-[10px] border border-[var(--border)] bg-[var(--surface)] p-3 sm:grid-cols-2">
                {visibleExercises.length === 0 ? (
                  <li className="col-span-full text-sm text-[var(--muted)]">
                    Nenhum exercício para os membros selecionados.
                  </li>
                ) : (
                  visibleExercises.map((ex) => (
                    <li key={ex.id}>
                      <label className="flex items-start gap-2 rounded-[8px] px-2 py-1.5 text-sm text-[var(--text)] hover:bg-[rgba(255,255,255,0.04)]">
                        <input
                          type="checkbox"
                          className="mt-0.5 accent-[var(--primary)]"
                          checked={selected.includes(ex.id)}
                          onChange={() => toggle(ex.id)}
                        />
                        <span>
                          <span className="font-medium">{ex.name}</span>
                          <span className="mt-0.5 block text-xs text-[var(--muted)]">
                            {ex.muscleGroup}
                            {ex.difficulty ? ` · ${ex.difficulty}` : ''}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))
                )}
              </ul>
            ) : (
              <p className="text-sm text-[var(--muted)]">
                Nenhum exercício no catálogo — o treino será criado sem exercícios.
              </p>
            )}
            {selected.length > 0 ? (
              <p className="mt-2 text-xs text-[var(--muted)]">{selected.length} exercício(s) selecionado(s)</p>
            ) : null}
          </div>
          <FormRow>
            <FormSelect
              label="Dificuldade"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyValue)}
              options={DIFFICULTY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
              data-testid="workout-difficulty"
            />
          </FormRow>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando…' : 'Criar treino'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => void onAiSuggest()}>
              Sugestão IA
            </Button>
          </div>
        </form>
      </Card>

      <section>
        <h3 className="movvo-title mb-3 text-lg">Treinos do aluno</h3>
        {items.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Nenhum treino cadastrado.</p>
        ) : (
          <ul className="movvo-list" data-testid="student-workouts-list">
            {items.map((w) => (
              <li key={w.id} className="movvo-list-item flex-wrap">
                <span>
                  {w.name} · {STATUS_LABEL[String(w.status)] || w.status} · v{w.version}
                  {w.exercises?.length ? ` · ${w.exercises.length} exercício(s)` : ''}
                </span>
                <span className="flex flex-wrap gap-1">
                  <Button
                    type="button"
                    variant="secondary"
                    className="!px-2 !py-1 text-xs"
                    disabled={viewingId === w.id}
                    onClick={() => void onView(w)}
                    data-testid={`view-student-workout-${w.id}`}
                  >
                    {viewingId === w.id ? 'Abrindo…' : 'Visualizar'}
                  </Button>
                  {w.status === 'draft' ? (
                    <Button
                      type="button"
                      variant="secondary"
                      className="!px-2 !py-1 text-xs"
                      onClick={() =>
                        void run(() => workoutsApi.publishWorkout(accessToken, w.id), 'Treino publicado')
                      }
                    >
                      Publicar
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="secondary"
                    className="!px-2 !py-1 text-xs"
                    onClick={() =>
                      void run(() => workoutsApi.duplicateWorkout(accessToken, w.id), 'Treino duplicado')
                    }
                  >
                    Duplicar
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="!px-2 !py-1 text-xs"
                    onClick={() =>
                      void run(
                        () => workoutsApi.completeSession(accessToken, w.id),
                        'Sessão registrada',
                      )
                    }
                  >
                    Concluir sessão
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    className="!px-2 !py-1 text-xs"
                    onClick={() => void onDelete(w)}
                    data-testid={`delete-student-workout-${w.id}`}
                  >
                    Excluir
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal
        open={Boolean(viewing)}
        title={viewing?.name || 'Treino'}
        onClose={() => setViewing(null)}
      >
        {viewing ? (
          <WorkoutViewBody
            workout={viewing}
            exerciseNameById={exerciseNameById}
          />
        ) : null}
      </Modal>
    </div>
  );
}

function WorkoutViewBody({
  workout,
  exerciseNameById,
}: {
  workout: Workout;
  exerciseNameById: Map<string, string>;
}) {
  const days = workout.daysJson || {};
  const groups = Array.isArray(days.muscleGroups)
    ? (days.muscleGroups as unknown[]).map(String).filter(Boolean)
    : [];
  const difficulty = typeof days.difficulty === 'string' ? days.difficulty : null;
  const rows = [...(workout.exercises || [])].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="space-y-4" data-testid="student-workout-view">
      <p className="text-sm text-[var(--muted)]">
        {STATUS_LABEL[String(workout.status)] || workout.status}
        {workout.objective ? ` · ${workout.objective}` : ''}
        {` · v${workout.version}`}
        {difficulty ? ` · ${difficultyLabel(difficulty)}` : ''}
        {groups.length ? ` · ${groups.join(', ')}` : ''}
      </p>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">Nenhum exercício neste treino.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)] text-sm">
          {rows.map((ex, i) => (
            <li key={ex.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
              <span className="font-medium text-[var(--text)]">
                {i + 1}. {exerciseNameById.get(ex.exerciseId) || 'Exercício'}
              </span>
              <span className="text-xs text-[var(--muted)]">
                {ex.sets}×{ex.repetitions}
                {ex.load ? ` · ${ex.load}` : ''}
                {ex.restSeconds ? ` · descanso ${ex.restSeconds}s` : ''}
                {ex.notes ? ` · ${ex.notes}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href={`/app/treinos/construtor/${workout.id}`} className="movvo-btn movvo-btn-secondary text-sm">
          Abrir no construtor
        </Link>
      </div>
    </div>
  );
}
