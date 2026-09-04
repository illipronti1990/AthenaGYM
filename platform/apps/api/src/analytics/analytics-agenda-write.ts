import type { AuthContext, MovvoAiChatResponse } from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import { OperationsService } from '../operations/operations.service';
import {
  formatWhenLabel,
  parseScheduleDeleteFilter,
  parseScheduleDraft,
  scheduleTitleMatchesHint,
  summarizeSchedule,
} from './agenda-ai.helpers';
import type { AnalyticsRuntime, BiPersona } from './analytics.runtime';

export async function executeCreateScheduleFromChat(
  rt: AnalyticsRuntime,
  auth: AuthContext,
  question: string,
  sources: string[],
): Promise<MovvoAiChatResponse> {
  sources.push('agenda');
  const unitId = auth.defaultUnitId || auth.unitIds?.[0] || null;
  if (!unitId) {
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer:
        'Não encontrei a unidade padrão do seu usuário. Defina a unidade no perfil ou no seletor e tente de novo.',
    };
  }
  if (!auth.permissions?.includes('operations.create') && !auth.isSuperAdmin) {
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer: 'Seu perfil não tem permissão para criar aulas na agenda (operations.create).',
    };
  }

  const draft = parseScheduleDraft(question);
  if (draft.missingTitle || !draft.title) {
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer:
        'Para criar a aula, diga o nome. Ex.: "crie uma agenda chamada Spin G10 às 10h do dia 07/08 na sala 2" ou "agende uma aula de Yoga amanhã às 10h".',
      data: { draft },
    };
  }

  let roomId: string | undefined;
  let roomNote = '';
  if (draft.roomHint) {
    try {
      const rooms = await rt.operations.listRooms(auth);
      const hint = draft.roomHint.toLowerCase();
      const match = rooms.find((r) => {
        const name = String(r.name || '').toLowerCase();
        const digits = name.replace(/\D/g, '');
        return (
          name === hint ||
          name === `sala ${hint}` ||
          name.endsWith(` ${hint}`) ||
          name.includes(hint) ||
          (digits.length > 0 && digits === hint.replace(/\D/g, ''))
        );
      });
      if (match) {
        roomId = match.id;
        roomNote = ` · sala ${match.name}`;
      } else {
        roomNote = ` (sala "${draft.roomHint}" não encontrada — criei sem vincular sala)`;
      }
    } catch {
      roomNote = ` (não consegui consultar salas — criei sem sala)`;
    }
  }

  const user: AuthUser = { id: auth.userId, email: auth.email || undefined };
  try {
    const schedule = await rt.operations.createSchedule(user, auth, {
      unitId,
      title: draft.title,
      type: 'class',
      startAt: draft.startAt,
      endAt: draft.endAt,
      teacherId: auth.userId,
      roomId,
      maxCapacity: draft.maxCapacity,
    });
    const assumed = draft.assumedDateTime
      ? ' (usei amanhã às 10h por padrão — diga data/hora se quiser outro horário)'
      : '';
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer: `Aula criada: "${schedule.title}" em ${formatWhenLabel(schedule.startAt)} · capacidade ${schedule.maxCapacity}${roomNote}.${assumed}`,
      data: {
        actionResult: 'schedule_created',
        schedule: summarizeSchedule(schedule),
        roomId: roomId || null,
      },
    };
  } catch (e) {
    const message =
      e instanceof Error
        ? e.message
        : 'Não foi possível criar a aula.';
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer:
        message.includes('Conflict') ||
        /conflito|já possui aula|already/i.test(message)
          ? `Não consegui criar: ${message}. Escolha outro horário ou cancele a aula conflitante na Agenda.`
          : message,
      data: { draft },
    };
  }
}

export async function executeDeleteSchedulesFromChat(
  rt: AnalyticsRuntime,
  auth: AuthContext,
  persona: Extract<BiPersona, 'admin' | 'professor'>,
  question: string,
  sources: string[],
): Promise<MovvoAiChatResponse> {
  sources.push('agenda');
  if (!auth.permissions?.includes('operations.update') && !auth.isSuperAdmin) {
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer: 'Seu perfil não tem permissão para cancelar aulas na agenda (operations.update).',
    };
  }

  const filter = parseScheduleDeleteFilter(question);
  if (filter.missingTitle || !filter.titleHint) {
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer:
        'Para excluir, diga o nome da aula e o dia. Ex.: "exclua todas as aulas SPIN G10 do dia 07/08".',
      data: { filter },
    };
  }
  if (filter.missingDate || !filter.dayFrom || !filter.dayTo) {
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer: `Para excluir "${filter.titleHint}", informe o dia. Ex.: "exclua todas as aulas ${filter.titleHint} do dia 07/08".`,
      data: { filter },
    };
  }

  let schedules: Awaited<ReturnType<OperationsService['listSchedules']>> = [];
  try {
    schedules = await rt.operations.listSchedules(auth, {
      from: filter.dayFrom,
      to: filter.dayTo,
      type: 'class',
    });
  } catch (e) {
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer: e instanceof Error ? e.message : 'Não consegui consultar a agenda.',
    };
  }

  let matches = schedules.filter(
    (s) =>
      s.status !== 'cancelled' &&
      !s.isBlock &&
      scheduleTitleMatchesHint(s.title, filter.titleHint!),
  );

  if (persona === 'professor') {
    matches = matches.filter((s) => !s.teacherId || s.teacherId === auth.userId);
  }

  if (filter.hour != null) {
    matches = matches.filter((s) => {
      const h = new Date(s.startAt).getHours();
      return h === filter.hour;
    });
  }

  if (!matches.length) {
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer: `Não encontrei aulas "${filter.titleHint}" ativas nesse dia${
        filter.hour != null ? ` às ${filter.hour}h` : ''
      }${persona === 'professor' ? ' sob sua responsabilidade' : ''}.`,
      data: { filter, actionResult: 'schedule_delete_none' },
    };
  }

  if (!filter.deleteAll && filter.hour == null && matches.length > 1) {
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer: `Encontrei ${matches.length} aulas "${filter.titleHint}":\n${matches
        .map((s, i) => `${i + 1}. ${formatWhenLabel(s.startAt)}`)
        .join('\n')}\nConfirme com "exclua todas as aulas ${filter.titleHint} do dia DD/MM" ou informe o horário (ex.: às 14h).`,
      data: {
        filter,
        candidates: matches.map(summarizeSchedule),
      },
    };
  }

  const user: AuthUser = { id: auth.userId, email: auth.email || undefined };
  const cancelled: Array<ReturnType<typeof summarizeSchedule>> = [];
  const errors: string[] = [];
  for (const s of matches) {
    try {
      const updated = await rt.operations.cancelSchedule(user, auth, s.id);
      cancelled.push(summarizeSchedule(updated));
    } catch (e) {
      errors.push(
        `${s.title} (${formatWhenLabel(s.startAt)}): ${
          e instanceof Error ? e.message : 'falha'
        }`,
      );
    }
  }

  if (!cancelled.length) {
    return {
      provider: 'movvo-action',
      llm: 'rules',
      sources: ['agenda'],
      answer: `Não consegui excluir: ${errors.join('; ') || 'erro desconhecido'}.`,
      data: { filter, errors },
    };
  }

  const hours = cancelled
    .map((s) => {
      try {
        return `${new Date(s.startAt).getHours()}h`;
      } catch {
        return formatWhenLabel(s.startAt);
      }
    })
    .join(', ');

  return {
    provider: 'movvo-action',
    llm: 'rules',
    sources: ['agenda'],
    answer: `Excluí ${cancelled.length} aula(s) "${filter.titleHint}" (${hours}).${
      errors.length ? ` Algumas falharam: ${errors.join('; ')}` : ''
    } A grade deve atualizar em instantes.`,
    data: {
      actionResult: 'schedules_cancelled',
      cancelled,
      filter,
      errors: errors.length ? errors : undefined,
    },
  };
}
