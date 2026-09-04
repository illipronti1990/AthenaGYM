import { NotFoundException } from '@nestjs/common';
import { deltaPercent } from '@movvo/sdk-bi';
import type { AuthContext } from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import { requireCompanyId, type AnalyticsRuntime } from './analytics.runtime';
import { CreateGoalDto } from './dto/analytics.dto';

export async function listGoals(rt: AnalyticsRuntime, auth: AuthContext) {
  const companyId = requireCompanyId(auth);
  const rows = await rt.repo.listGoals(companyId);
  const m = await rt.repo.computeMetrics(companyId);
  const metricValue = (metric: string) => {
    switch (metric) {
      case 'revenue':
        return m.revenueMonth;
      case 'checkins':
        return m.checkins;
      case 'enrollments':
        return m.enrollments;
      case 'renewals':
        return Math.max(0, m.activeStudents - m.cancellations);
      case 'profit':
        return m.profit;
      default:
        return 0;
    }
  };
  return rows.map((r) => rt.repo.mapGoal(r as Record<string, unknown>, metricValue(String(r.metric))));
}

export async function createGoal(
  rt: AnalyticsRuntime,
  user: AuthUser,
  auth: AuthContext,
  dto: CreateGoalDto,
) {
  const companyId = requireCompanyId(auth);
  try {
    const row = await rt.repo.createGoal({
      company_id: companyId,
      unit_id: dto.unitId ?? null,
      metric: dto.metric,
      target_value: dto.targetValue,
      period_start: dto.periodStart,
      period_end: dto.periodEnd,
      label: dto.label ?? null,
      active: true,
      created_by: user.id,
    });
    const goals = await listGoals(rt, auth);
    return goals.find((g) => g.id === String(row.id)) || rt.repo.mapGoal(row);
  } catch {
    const m = await rt.repo.computeMetrics(companyId);
    const current =
      dto.metric === 'revenue'
        ? m.revenueMonth
        : dto.metric === 'checkins'
          ? m.checkins
          : dto.metric === 'enrollments'
            ? m.enrollments
            : dto.metric === 'profit'
              ? m.profit
              : 0;
    return rt.repo.mapGoal(
      {
        id: `stub-goal-${Date.now()}`,
        company_id: companyId,
        unit_id: dto.unitId ?? null,
        metric: dto.metric,
        target_value: dto.targetValue,
        period_start: dto.periodStart,
        period_end: dto.periodEnd,
        label: dto.label ?? 'Meta (pendente migration)',
        active: true,
        created_at: new Date().toISOString(),
      },
      current,
    );
  }
}

export function listAlerts(rt: AnalyticsRuntime, auth: AuthContext) {
  return rt.repo.listAlerts(requireCompanyId(auth));
}

export async function markAlertRead(rt: AnalyticsRuntime, auth: AuthContext, id: string) {
  const alert = await rt.repo.markAlertRead(requireCompanyId(auth), id);
  if (!alert) throw new NotFoundException('alert_not_found');
  return alert;
}

export async function refreshAlerts(rt: AnalyticsRuntime, auth: AuthContext) {
  const companyId = requireCompanyId(auth);
  const m = await rt.repo.computeMetrics(companyId);
  const { full, overloaded } = await rt.repo.fullSchedulesToday(companyId);
  const overdue = await rt.repo.listOverdueStudents(companyId, 5);
  const rows: Record<string, unknown>[] = [];

  if (deltaPercent(m.revenueMonth, m.prevRevenue) <= -10) {
    rows.push({
      company_id: companyId,
      code: 'revenue_down',
      severity: 'warning',
      title: 'Receita caiu',
      message: `Receita do mês caiu ${Math.abs(deltaPercent(m.revenueMonth, m.prevRevenue))}% vs mês anterior.`,
      recommendation: 'Acelere campanhas e cobranças.',
      evidence: { revenueMonth: m.revenueMonth, prevRevenue: m.prevRevenue },
    });
  }
  if (deltaPercent(m.cancellations, m.prevCancellations) >= 15) {
    rows.push({
      company_id: companyId,
      code: 'cancellations_up',
      severity: 'warning',
      title: 'Cancelamentos aumentaram',
      message: `Cancelamentos subiram para ${m.cancellations} no período.`,
      recommendation: 'Ative recuperação de churn no CRM.',
      evidence: { cancellations: m.cancellations },
    });
  }
  if (m.cashAvailable < 0) {
    rows.push({
      company_id: companyId,
      code: 'negative_cash',
      severity: 'critical',
      title: 'Caixa negativo',
      message: `Caixa estimado: R$ ${m.cashAvailable.toFixed(2)}.`,
      recommendation: 'Priorize inadimplentes VIP.',
      evidence: { cashAvailable: m.cashAvailable },
    });
  }
  for (const f of full.slice(0, 3)) {
    rows.push({
      company_id: companyId,
      code: 'class_full',
      severity: 'info',
      title: 'Turma lotada',
      message: `${f.title} com ${f.occupancy}% de ocupação.`,
      recommendation: 'Abra nova turma no horário seguinte.',
      evidence: f,
    });
  }
  for (const t of overloaded.slice(0, 2)) {
    rows.push({
      company_id: companyId,
      code: 'teacher_overload',
      severity: 'warning',
      title: 'Professor sobrecarregado',
      message: `Professor ${t.id.slice(0, 8)} com ${t.count} aulas hoje.`,
      recommendation: 'Redistribua turmas ou contrate reforço.',
      evidence: t,
    });
  }
  if (overdue[0]) {
    rows.push({
      company_id: companyId,
      code: 'vip_overdue',
      severity: 'warning',
      title: 'Aluno VIP inadimplente',
      message: `${overdue[0].name} com título vencido de R$ ${overdue[0].amount}.`,
      recommendation: 'Cobrança personalizada hoje.',
      evidence: overdue[0],
    });
  }

  return rt.repo.insertAlerts(rows);
}

export function connectors(rt: AnalyticsRuntime, auth: AuthContext) {
  return rt.repo.ensureConnectors(requireCompanyId(auth));
}
