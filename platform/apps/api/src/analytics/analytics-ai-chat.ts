import { isOllamaConfigured, movvoOllamaAnswer } from '@movvo/ai-sdk';
import type { AuthContext, MovvoAiChatResponse } from '@movvo/shared';
import { tryAgendaChatActions } from './analytics-agenda-read';
import { buildAiGrounding, rulesFallbackAnswer } from './analytics-ai-insights';
import { requireCompanyId, resolveBiPersona, type AnalyticsRuntime } from './analytics.runtime';
import { AiChatDto } from './dto/analytics.dto';

export async function aiChat(
  rt: AnalyticsRuntime,
  auth: AuthContext,
  dto: AiChatDto,
): Promise<MovvoAiChatResponse> {
  const companyId = requireCompanyId(auth);
  const persona = resolveBiPersona(auth);

  const { metrics, context, sources } = await buildAiGrounding(rt, companyId, dto.question);

  if (persona === 'aluno') {
    delete (context.metrics as Record<string, unknown>).revenueDay;
    delete (context.metrics as Record<string, unknown>).revenueMonth;
    delete (context.metrics as Record<string, unknown>).revenueYear;
    delete (context.metrics as Record<string, unknown>).mrr;
    delete (context.metrics as Record<string, unknown>).profit;
    delete (context.metrics as Record<string, unknown>).delinquency;
    delete (context.metrics as Record<string, unknown>).cashAvailable;
    delete context.overdueStudents;
    delete context.forecastRevenueMonth;
    delete context.topPlan;
  } else if (persona === 'professor') {
    delete (context.metrics as Record<string, unknown>).revenueDay;
    delete (context.metrics as Record<string, unknown>).revenueMonth;
    delete (context.metrics as Record<string, unknown>).revenueYear;
    delete (context.metrics as Record<string, unknown>).mrr;
    delete (context.metrics as Record<string, unknown>).profit;
    delete (context.metrics as Record<string, unknown>).delinquency;
    delete (context.metrics as Record<string, unknown>).cashAvailable;
    delete context.overdueStudents;
    delete context.forecastRevenueMonth;
    context.todayClasses = await rt.repo.fullSchedulesToday(companyId);
  }

  const agendaAction = await tryAgendaChatActions(rt, auth, persona, dto.question, context, sources);
  if (agendaAction) {
    return { ...agendaAction, persona };
  }

  context.persona = persona;
  const fallback = rulesFallbackAnswer(dto.question, metrics, context);
  fallback.persona = persona;

  if (persona === 'aluno' && /fatur|receita|inadimpl|lucro|caixa|cobrar/i.test(dto.question)) {
    return {
      provider: 'movvo-rules',
      llm: 'not_configured',
      persona,
      sources: ['portal'],
      answer:
        'Como aluno, não tenho acesso a dados financeiros da academia. Posso ajudar com treinos, agenda e frequência no portal.',
    };
  }

  if (!isOllamaConfigured()) return fallback;

  try {
    const llm = await movvoOllamaAnswer({
      question: dto.question,
      persona,
      history: (dto.history || []).map((h) => ({ role: h.role, content: h.content })),
      context: {
        ...context,
        rulesHint: fallback.answer,
      },
      systemExtra:
        persona === 'aluno'
          ? 'PROIBIDO dizer que cancelou ou reservou. Se o usuário pedir isso, diga para confirmar com "reservar a aula N" / "cancelar a aula N" (o backend executa). Use só myAgenda/openClasses do JSON.'
          : persona === 'professor'
            ? 'PROIBIDO dizer que não tem permissão para criar aulas. PROIBIDO afirmar que excluiu/cancelou aulas sem actionResult. Se pedirem excluir e o backend não executou, peça: "exclua todas as aulas NOME do dia DD/MM". Criação: "crie uma agenda chamada NOME às 10h do dia DD/MM".'
            : 'Se o contexto tiver agenda/openClasses, responda com horários reais. Reservas/cancelamentos pelo chat são para o perfil aluno. PROIBIDO afirmar exclusão de aulas sem actionResult.',
    });
    return {
      provider: 'ollama',
      llm: llm.model,
      persona,
      sources,
      answer: llm.content,
      data: { ...context, persona },
    };
  } catch {
    return {
      ...fallback,
      persona,
      answer: `${fallback.answer} (resposta local — Ollama indisponível)`,
    };
  }
}
