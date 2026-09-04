import { buildInsights, deltaPercent } from '@movvo/sdk-bi';
import { isOllamaConfigured, movvoOllamaAnswer } from '@movvo/ai-sdk';
import type { AuthContext, BiInsight, BiInsightsResponse, MovvoAiChatResponse } from '@movvo/shared';
import { formatOpenClassesList, formatWhenLabel, isAgendaQuestion } from './agenda-ai.helpers';
import { buildForecasts } from './analytics-predictions';
import { requireCompanyId, resolveBiPersona, type AnalyticsRuntime } from './analytics.runtime';
import { AnalyticsRepository } from './analytics.repository';
import { AiInsightsDto } from './dto/analytics.dto';

export async function buildAiGrounding(
  rt: AnalyticsRuntime,
  companyId: string,
  question: string,
) {
  const q = question.toLowerCase();
  const m = await rt.repo.computeMetrics(companyId);
  const sources: string[] = ['executive', 'kpi'];
  const context: Record<string, unknown> = {
    metrics: {
      revenueDay: m.revenueDay,
      revenueMonth: m.revenueMonth,
      revenueYear: m.revenueYear,
      mrr: m.mrr,
      avgTicket: m.avgTicket,
      profit: m.profit,
      churnPct: m.churn,
      delinquency: m.delinquency,
      cashAvailable: m.cashAvailable,
      checkins: m.checkins,
      newStudents: m.newStudents,
      cancellations: m.cancellations,
      frequency: m.frequency,
      occupancyPct: m.occupancy,
      activeStudents: m.activeStudents,
      leads: m.leads,
      enrollments: m.enrollments,
    },
  };

  if (q.includes('inadimpl') || q.includes('cobrar') || q.includes('cobrança')) {
    context.overdueStudents = await rt.repo.listOverdueStudents(companyId, 15);
    sources.push('receivables');
  }
  if (q.includes('professor') || q.includes('retenção')) {
    context.topTeacher = await rt.repo.topTeacherByStudents(companyId);
    sources.push('schedules');
  }
  if (q.includes('plano')) {
    context.topPlan = await rt.repo.topPlan(companyId);
    sources.push('enrollments');
  }
  if (q.includes('sem treinar') || (q.includes('sem') && q.includes('check'))) {
    const days = q.includes('30') ? 30 : 15;
    context.studentsWithoutCheckinDays = days;
    context.studentsWithoutCheckin = await rt.repo.studentsWithoutCheckin(companyId, days);
    sources.push('checkins');
  }
  if (q.includes('previsão') || q.includes('projet') || q.includes('final do mês')) {
    context.forecastRevenueMonth = (await buildForecasts(rt, companyId, 'revenue_month'))[0];
    sources.push('forecast');
  }
  if (q.includes('modalidade')) {
    context.modalities = (await rt.repo.modalityHeatmap(companyId)).slice(0, 8);
    sources.push('schedules');
  }

  return { metrics: m, context, sources };
}

export function rulesFallbackAnswer(
  question: string,
  m: Awaited<ReturnType<AnalyticsRepository['computeMetrics']>>,
  context: Record<string, unknown>,
): MovvoAiChatResponse {
  const q = question.toLowerCase();

  if (q.includes('fatur') || q.includes('receita') || (q.includes('quanto') && q.includes('mês'))) {
    return {
      provider: 'movvo-rules',
      llm: 'not_configured',
      sources: ['receivables', 'fact_revenue'],
      answer: `Receita do mês: R$ ${m.revenueMonth.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.`,
      data: { revenueMonth: m.revenueMonth },
    };
  }
  if (q.includes('inadimpl')) {
    const overdue = (context.overdueStudents as Array<{ name: string }> | undefined) || [];
    return {
      provider: 'movvo-rules',
      llm: 'not_configured',
      sources: ['receivables'],
      answer: `Inadimplência: R$ ${m.delinquency.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}. Alunos: ${
        overdue.map((o) => o.name).join(', ') || 'nenhum'
      }.`,
      data: { delinquency: m.delinquency, overdue },
    };
  }
  if (q.includes('cobrar') || q.includes('cobrança')) {
    const overdue =
      (context.overdueStudents as Array<{ name: string; amount: number }> | undefined) || [];
    return {
      provider: 'movvo-rules',
      llm: 'not_configured',
      sources: ['receivables'],
      answer: overdue.length
        ? `Cobrar hoje: ${overdue.map((o) => `${o.name} (R$ ${o.amount})`).join('; ')}.`
        : 'Nenhum título vencido para cobrança hoje.',
      data: { overdue },
    };
  }
  if (q.includes('professor') && (q.includes('mais') || q.includes('retenção') || q.includes('aluno'))) {
    const top = context.topTeacher as { label: string; value: number } | null;
    return {
      provider: 'movvo-rules',
      llm: 'not_configured',
      sources: ['schedules', 'class_enrollments'],
      answer: top
        ? `Professor com mais alunos: ${top.label} (${top.value} reservas).`
        : 'Sem dados de professores no período.',
      data: { top },
    };
  }
  if (q.includes('plano') && (q.includes('vende') || q.includes('mais') || q.includes('vendido'))) {
    const top = context.topPlan as { label: string; value: number } | null;
    return {
      provider: 'movvo-rules',
      llm: 'not_configured',
      sources: ['enrollments'],
      answer: top
        ? `Plano mais vendido: ${top.label} (${top.value} matrículas).`
        : 'Sem matrículas para ranquear planos.',
      data: { top },
    };
  }
  if (q.includes('sem treinar') || (q.includes('sem') && q.includes('check'))) {
    const days = Number(context.studentsWithoutCheckinDays || 15);
    const list = (context.studentsWithoutCheckin as Array<{ name: string }> | undefined) || [];
    return {
      provider: 'movvo-rules',
      llm: 'not_configured',
      sources: ['checkins', 'students'],
      answer: list.length
        ? `${list.length} aluno(s) há mais de ${days} dias sem treinar: ${list
            .slice(0, 10)
            .map((s) => s.name)
            .join(', ')}.`
        : `Nenhum aluno ativo sem check-in há ${days} dias.`,
      data: { students: list },
    };
  }
  if (q.includes('previsão') || q.includes('projet') || q.includes('final do mês')) {
    const f = context.forecastRevenueMonth as { value: number; confidence: number } | undefined;
    return {
      provider: 'movvo-rules',
      llm: 'not_configured',
      sources: ['forecast'],
      answer: f
        ? `Previsão de receita do mês: R$ ${f.value.toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
          })} (confiança ${f.confidence}%).`
        : 'Sem dados suficientes para previsão.',
      data: { forecast: f },
    };
  }
  if (q.includes('modalidade') && q.includes('lucro')) {
    const heat = (context.modalities as Array<{ label: string; value: number }> | undefined) || [];
    const top = heat[0];
    return {
      provider: 'movvo-rules',
      llm: 'not_configured',
      sources: ['schedules'],
      answer: top
        ? `Modalidade mais procurada: ${top.label} (${top.value} reservas). Lucro por modalidade detalhado depende de rateio financeiro.`
        : 'Sem dados de modalidades.',
      data: { modalities: heat },
    };
  }
  if (isAgendaQuestion(question)) {
    const open =
      (context.openClasses as Array<{ id: string; title: string; startAt: string }> | undefined) ||
      [];
    const upcoming =
      (context.myAgenda as Array<{
        id: string;
        title: string;
        startAt: string;
        enrollmentStatus?: string;
      }> | undefined) || [];
    if (upcoming.length || open.length) {
      const parts: string[] = [];
      if (upcoming.length) {
        parts.push(
          `Suas reservas:\n${upcoming
            .slice(0, 8)
            .map(
              (s) =>
                `• ${s.title} — ${formatWhenLabel(s.startAt)}${s.enrollmentStatus ? ` (${s.enrollmentStatus})` : ''}`,
            )
            .join('\n')}`,
        );
      } else {
        parts.push('Você não tem reservas ativas.');
      }
      if (open.length) {
        parts.push(`Aulas disponíveis:\n${formatOpenClassesList(open)}`);
        parts.push('Para reservar, diga por exemplo: "reservar a aula 1" ou o nome/data da aula.');
      }
      return {
        provider: 'movvo-rules',
        llm: 'not_configured',
        sources: ['agenda'],
        answer: parts.join('\n\n'),
        data: { myAgenda: upcoming, openClasses: open },
      };
    }
  }
  return {
    provider: 'movvo-rules',
    llm: 'not_configured',
    sources: [],
    answer:
      'Pergunte sobre faturamento do mês, inadimplentes, agenda/aulas, quem cobrar, professor com mais alunos, plano mais vendido, alunos sem treinar ou previsão de receita.',
  };
}

export async function aiInsights(
  rt: AnalyticsRuntime,
  auth: AuthContext,
  dto: AiInsightsDto,
): Promise<BiInsightsResponse> {
  const companyId = requireCompanyId(auth);
  const persona = resolveBiPersona(auth);
  const m = await rt.repo.computeMetrics(companyId);
  const insights: BiInsight[] = buildInsights({
    delinquencyDeltaPct: deltaPercent(m.delinquency, Math.max(1, m.delinquency * 0.88)),
    occupancyPct: m.occupancy,
    cancellationsDeltaPct: deltaPercent(m.cancellations, m.prevCancellations),
    premiumFrequencyDeltaPct: -18,
    cashAvailable: m.cashAvailable,
    revenueDeltaPct: deltaPercent(m.revenueMonth, m.prevRevenue),
  });
  const filtered =
    persona === 'admin'
      ? insights
      : insights.filter((i) => ['peak_occupancy', 'stable', 'premium_freq_down'].includes(i.code));

  const base: BiInsightsResponse = {
    provider: 'movvo-rules',
    llm: 'not_configured',
    question: dto.question || null,
    insights: filtered,
    sources: ['executive', 'kpi', 'occupancy', 'receivables'],
  };

  if (!isOllamaConfigured()) return base;

  try {
    const llm = await movvoOllamaAnswer({
      question:
        dto.question || 'Com base nos indicadores e insights, priorize 3 ações.',
      context: { metrics: m, ruleInsights: filtered },
      persona,
      systemExtra:
        'Retorne texto curto em português. Pode reforçar ou complementar os insights de regras, sem contradizer os números.',
    });
    return {
      ...base,
      provider: 'ollama',
      llm: llm.model,
      insights: [
        {
          severity: 'info',
          code: 'ollama_summary',
          title: 'Movvo AI (Ollama)',
          recommendation: llm.content,
          evidence: { model: llm.model, persona },
        },
        ...filtered,
      ],
    };
  } catch {
    return base;
  }
}
