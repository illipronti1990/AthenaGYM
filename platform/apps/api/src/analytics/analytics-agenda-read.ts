import type { AuthContext, MovvoAiChatResponse } from '@movvo/shared';
import {
  classCancelBlockMessage,
  CLASS_CANCEL_CUTOFF_MINUTES,
} from '@movvo/shared';
import { OperationsService } from '../operations/operations.service';
import {
  formatOpenClassesList,
  formatWhenLabel,
  isAgendaQuestion,
  isCancelAgendaIntent,
  isCreateScheduleIntent,
  isDeleteScheduleIntent,
  isReserveIntent,
  matchOpenClass,
  matchUpcomingClass,
  summarizeSchedule,
  summarizeUpcoming,
} from './agenda-ai.helpers';
import {
  executeCreateScheduleFromChat,
  executeDeleteSchedulesFromChat,
} from './analytics-agenda-write';
import type { AnalyticsRuntime, BiPersona } from './analytics.runtime';

export async function tryAgendaChatActions(
  rt: AnalyticsRuntime,
  auth: AuthContext,
  persona: BiPersona,
  question: string,
  context: Record<string, unknown>,
  sources: string[],
): Promise<MovvoAiChatResponse | null> {
  const wantsAgenda =
    isAgendaQuestion(question) ||
    isReserveIntent(question) ||
    isCancelAgendaIntent(question) ||
    isCreateScheduleIntent(question) ||
    isDeleteScheduleIntent(question) ||
    persona === 'aluno';

  if (!wantsAgenda) return null;

  if (
    isCreateScheduleIntent(question) &&
    (persona === 'professor' || persona === 'admin')
  ) {
    return executeCreateScheduleFromChat(rt, auth, question, sources);
  }

  if (
    isDeleteScheduleIntent(question) &&
    (persona === 'professor' || persona === 'admin')
  ) {
    return executeDeleteSchedulesFromChat(rt, auth, persona, question, sources);
  }

  let portal: Awaited<ReturnType<OperationsService['portalAgenda']>> | null = null;
  try {
    portal = await rt.operations.portalAgenda(auth);
  } catch {
    if (persona === 'aluno') {
      return {
        provider: 'movvo-rules',
        llm: 'rules',
        sources: ['agenda'],
        answer:
          'Não encontrei sua ficha de aluno vinculada a este login. Peça à recepção para associar seu e-mail à matrícula.',
      };
    }
    try {
      const from = new Date().toISOString();
      const to = new Date(Date.now() + 30 * 24 * 3600_000).toISOString();
      const schedules = await rt.operations.listSchedules(auth, { from, to, type: 'class' });
      const open = schedules
        .filter((s) => s.type === 'class' && s.status === 'scheduled' && !s.isBlock)
        .slice(0, 20)
        .map(summarizeSchedule);
      context.openClasses = open;
      sources.push('agenda');
      if (isReserveIntent(question)) {
        return {
          provider: 'movvo-rules',
          llm: 'rules',
          sources: ['agenda'],
          answer:
            'Reserva pelo chat está disponível no perfil aluno. Como professor/gestor, você pode criar aulas (ex.: "agende uma aula de Yoga amanhã às 10h") ou pedir ao aluno para reservar no portal.',
          data: { openClasses: open },
        };
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  const myAgenda = summarizeUpcoming(portal.upcoming);
  const openClasses = portal.openClasses.map(summarizeSchedule);
  context.myAgenda = myAgenda;
  context.openClasses = openClasses;
  context.studentName = portal.student.fullName;
  context.cancelCutoffMinutes = CLASS_CANCEL_CUTOFF_MINUTES;
  sources.push('agenda');

  if (isCancelAgendaIntent(question)) {
    const target = matchUpcomingClass(question, myAgenda);
    if (!target) {
      if (!myAgenda.length) {
        return {
          provider: 'movvo-action',
          llm: 'rules',
          sources: ['agenda'],
          answer: 'Você não tem reservas ativas para cancelar.',
          data: { myAgenda, openClasses },
        };
      }
      return {
        provider: 'movvo-action',
        llm: 'rules',
        sources: ['agenda'],
        answer: `Qual reserva deseja cancelar?\n${myAgenda
          .map(
            (s, i) =>
              `${i + 1}. ${s.title} — ${formatWhenLabel(s.startAt)}${s.canCancel === false ? ' (bloqueado)' : ''}`,
          )
          .join('\n')}`,
        data: { myAgenda, openClasses },
      };
    }
    const blocked = classCancelBlockMessage(target.startAt);
    if (blocked) {
      return {
        provider: 'movvo-action',
        llm: 'rules',
        sources: ['agenda'],
        answer: blocked,
        data: { myAgenda, openClasses, scheduleId: target.id },
      };
    }
    try {
      const cancelled = await rt.operations.portalCancelEnroll(auth, target.id);
      let refreshedAgenda: ReturnType<typeof summarizeUpcoming> = [];
      let refreshedOpen: ReturnType<typeof summarizeSchedule>[] = [];
      try {
        const after = await rt.operations.portalAgenda(auth);
        refreshedAgenda = summarizeUpcoming(after.upcoming);
        refreshedOpen = after.openClasses.map(summarizeSchedule);
      } catch {
        /* ignore refresh errors */
      }
      return {
        provider: 'movvo-action',
        llm: 'rules',
        sources: ['agenda'],
        answer: `Cancelei sua reserva em "${target.title}" (${formatWhenLabel(target.startAt)}). Status: ${cancelled.status}. A aula voltou para disponíveis, se ainda estiver aberta.`,
        data: {
          actionResult: 'cancelled',
          cancelled,
          scheduleId: target.id,
          myAgenda: refreshedAgenda,
          openClasses: refreshedOpen,
        },
      };
    } catch (e) {
      return {
        provider: 'movvo-action',
        llm: 'rules',
        sources: ['agenda'],
        answer: e instanceof Error ? e.message : 'Não foi possível cancelar a reserva.',
        data: { myAgenda, openClasses },
      };
    }
  }

  if (isReserveIntent(question)) {
    const target = matchOpenClass(question, openClasses);
    if (!target) {
      if (!openClasses.length) {
        return {
          provider: 'movvo-action',
          llm: 'rules',
          sources: ['agenda'],
          answer: 'Não há aulas abertas para reserva no momento. Veja Minha agenda no portal.',
          data: { myAgenda, openClasses },
        };
      }
      return {
        provider: 'movvo-action',
        llm: 'rules',
        sources: ['agenda'],
        answer: `Qual aula deseja reservar?\n${formatOpenClassesList(openClasses)}\n\nResponda com o número (ex.: "reservar a aula 1") ou o nome/data.`,
        data: { myAgenda, openClasses },
      };
    }
    try {
      const enrollment = await rt.operations.portalEnroll(auth, target.id);
      const waitlist = enrollment.status === 'waitlist';
      let refreshedAgenda: ReturnType<typeof summarizeUpcoming> = [];
      let refreshedOpen: ReturnType<typeof summarizeSchedule>[] = [];
      try {
        const after = await rt.operations.portalAgenda(auth);
        refreshedAgenda = summarizeUpcoming(after.upcoming);
        refreshedOpen = after.openClasses.map(summarizeSchedule);
      } catch {
        /* ignore */
      }
      return {
        provider: 'movvo-action',
        llm: 'rules',
        sources: ['agenda'],
        answer: waitlist
          ? `A aula "${target.title}" (${formatWhenLabel(target.startAt)}) está lotada — você entrou na fila de espera${
              enrollment.waitlistPosition ? ` (posição ${enrollment.waitlistPosition})` : ''
            }.`
          : `Pronto! Reservei "${target.title}" em ${formatWhenLabel(target.startAt)}. Status: ${enrollment.status}.`,
        data: {
          actionResult: waitlist ? 'waitlisted' : 'reserved',
          enrollment,
          scheduleId: target.id,
          title: target.title,
          myAgenda: refreshedAgenda,
          openClasses: refreshedOpen,
        },
      };
    } catch (e) {
      return {
        provider: 'movvo-action',
        llm: 'rules',
        sources: ['agenda'],
        answer: e instanceof Error ? e.message : 'Não foi possível reservar a aula.',
        data: { myAgenda, openClasses },
      };
    }
  }

  return null;
}
