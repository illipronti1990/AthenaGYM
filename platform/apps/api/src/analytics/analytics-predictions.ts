import { forecastSeries, predictChurn } from '@movvo/sdk-bi';
import type { AuthContext, ForecastResult } from '@movvo/shared';
import { PREDICTIONS_RUN } from './events/analytics.events';
import { RunPredictionsDto } from './dto/analytics.dto';
import { AnalyticsRepository } from './analytics.repository';
import { requireCompanyId, type AnalyticsRuntime } from './analytics.runtime';

function buildNextBestActions(
  daysSinceCheckin: number,
  overdueInvoices: number,
  assessmentAgeDays: number,
): Array<{ type: string; label: string; priority: number }> {
  const actions: Array<{ type: string; label: string; priority: number }> = [];
  if (overdueInvoices > 0) {
    actions.push({ type: 'whatsapp', label: 'Enviar cobrança via WhatsApp', priority: 1 });
  }
  if (daysSinceCheckin > 14) {
    actions.push({ type: 'invite_class', label: 'Convidar para aula experimental', priority: 2 });
  }
  if (assessmentAgeDays > 90) {
    actions.push({ type: 'offer_assessment', label: 'Oferecer avaliação física gratuita', priority: 3 });
  }
  if (daysSinceCheckin > 7) {
    actions.push({ type: 'push_notification', label: 'Enviar notificação motivacional', priority: 4 });
  }
  return actions.sort((a, b) => a.priority - b.priority);
}

export async function runPredictions(
  rt: AnalyticsRuntime,
  auth: AuthContext,
  dto: RunPredictionsDto,
) {
  const companyId = requireCompanyId(auth);
  const type = dto.type || 'churn';
  const created: Awaited<ReturnType<AnalyticsRepository['insertPredictions']>> = [];

  if (type === 'churn' || type === 'finance_risk') {
    const students = await rt.repo.listStudentsForChurn(companyId);
    if (!students.length) return created;

    const studentIds = students.map((s) => String(s.id));
    const now = new Date();

    const [checkinMap, overdueMap, assessmentMap, workoutMap, checkins30d] = await Promise.all([
      rt.repo.getLastCheckinsByStudents(companyId, studentIds),
      rt.repo.getOverdueCountByStudents(companyId, studentIds),
      rt.repo.getLastAssessmentsByStudents(companyId, studentIds),
      rt.repo.getLastWorkoutsByStudents(companyId, studentIds),
      rt.repo.getCheckinCount30dByStudents(companyId, studentIds),
    ]);

    const rows = students.map((s) => {
      const sid = String(s.id);
      const lastCheckin = checkinMap.get(sid);
      const daysSinceLastCheckin = lastCheckin
        ? Math.ceil((now.getTime() - new Date(lastCheckin).getTime()) / 86400000)
        : 60;
      const overdueInvoices = overdueMap.get(sid) || 0;
      const lastAssessment = assessmentMap.get(sid);
      const lastWorkout = workoutMap.get(sid);
      const assessmentAgeDays = lastAssessment
        ? Math.ceil((now.getTime() - new Date(lastAssessment).getTime()) / 86400000)
        : 180;
      const workoutFreshnessDays = lastWorkout
        ? Math.ceil((now.getTime() - new Date(lastWorkout).getTime()) / 86400000)
        : 60;

      const pred = predictChurn({
        daysSinceLastCheckin,
        missedWorkouts30d: Math.min(10, Math.floor(workoutFreshnessDays / 3)),
        overdueInvoices,
        complaints90d: 0,
        planMonthsRemaining: 1,
        workoutFreshnessDays,
        checkins30d: checkins30d.get(sid) || 0,
      });

      const reasons = [...pred.reasons];
      if (assessmentAgeDays > 90) {
        reasons.push(`Não fez avaliação recente (${assessmentAgeDays} dias)`);
      }

      const nextBestActions = buildNextBestActions(
        daysSinceLastCheckin,
        overdueInvoices,
        assessmentAgeDays,
      );

      return {
        company_id: companyId,
        entity_type: 'student',
        entity_id: sid,
        prediction_type: 'churn',
        score: pred.score,
        label: pred.label,
        recommendation: pred.recommendation,
        features: {
          ...pred.features,
          name: s.full_name,
          reasons,
          nextBestActions,
          chancePct: Math.round(pred.score * 100),
        },
      };
    });

    if (rows.length) {
      created.push(...(await rt.repo.insertPredictions(rows)));
    }
  }

  if (
    type === 'revenue_month' ||
    type === 'revenue_year' ||
    type === 'cancellations' ||
    type === 'enrollments' ||
    type === 'cashflow' ||
    type === 'frequency'
  ) {
    const forecasts = await buildForecasts(rt, companyId, type);
    const rows = forecasts.map((f) => ({
      company_id: companyId,
      entity_type: 'company',
      entity_id: companyId,
      prediction_type: f.type,
      score: f.confidence / 100,
      label: f.label,
      recommendation: `Previsão ${f.label}: ${f.value} (confiança ${f.confidence}%)`,
      features: { ...f },
    }));
    if (rows.length) created.push(...(await rt.repo.insertPredictions(rows)));
  }

  if (type === 'lead_conversion') {
    // real leads only — no demo seed
  }

  rt.events.emit(PREDICTIONS_RUN, {
    companyId,
    type,
    count: created.length,
  });
  return created;
}

export async function buildForecasts(
  rt: AnalyticsRuntime,
  companyId: string,
  type?: string,
): Promise<ForecastResult[]> {
  const revenueSeries = await rt.repo.monthlyRevenueSeries(companyId, 6);
  const cancelSeries = await rt.repo.monthlyCancellationSeries(companyId, 6);
  const enrollSeries = await rt.repo.monthlyEnrollmentSeries(companyId, 6);
  const metrics = await rt.repo.computeMetrics(companyId);
  const all: ForecastResult[] = [];

  const revMonth = forecastSeries(revenueSeries, 1);
  all.push({
    type: 'revenue_month',
    value: revMonth.value,
    confidence: revMonth.confidence,
    unit: 'currency',
    label: 'Receita do mês',
    method: revMonth.method,
  });

  const revYear = forecastSeries(
    revenueSeries.map((v) => v * 12),
    1,
  );
  all.push({
    type: 'revenue_year',
    value: Math.round(revMonth.value * 12 * 100) / 100,
    confidence: Math.max(50, revYear.confidence - 10),
    unit: 'currency',
    label: 'Receita anual',
    method: revYear.method,
  });

  const canc = forecastSeries(cancelSeries, 1);
  all.push({
    type: 'cancellations',
    value: Math.round(canc.value),
    confidence: canc.confidence,
    unit: 'number',
    label: 'Cancelamentos',
    method: canc.method,
  });

  const enroll = forecastSeries(enrollSeries, 1);
  all.push({
    type: 'enrollments',
    value: Math.round(enroll.value),
    confidence: enroll.confidence,
    unit: 'number',
    label: 'Matrículas',
    method: enroll.method,
  });

  all.push({
    type: 'cashflow',
    value: Math.round((revMonth.value - metrics.expenses) * 100) / 100,
    confidence: Math.max(40, revMonth.confidence - 5),
    unit: 'currency',
    label: 'Fluxo de caixa',
    method: 'revenue_minus_expenses',
  });

  all.push({
    type: 'frequency',
    value: metrics.frequency,
    confidence: metrics.activeStudents > 0 ? 70 : 20,
    unit: 'number',
    label: 'Frequência média',
    method: 'current_baseline',
  });

  if (type && type !== 'all') return all.filter((f) => f.type === type);
  return all;
}

export async function listChurnRisk(rt: AnalyticsRuntime, auth: AuthContext) {
  const companyId = requireCompanyId(auth);
  const predictions = await rt.repo.listPredictions(companyId, 'churn');
  return predictions.map((p) => {
    const features = p.features as Record<string, unknown>;
    return {
      studentId: p.entityId,
      studentName: String(features.name || ''),
      score: p.score,
      chancePct: Number(features.chancePct ?? Math.round(p.score * 100)),
      label: p.label || 'unknown',
      reasons: (features.reasons as string[]) || [],
      nextBestActions: (features.nextBestActions as unknown[]) || [],
    };
  });
}

export async function refreshChurnRisk(rt: AnalyticsRuntime, auth: AuthContext) {
  return runPredictions(rt, auth, { type: 'churn' });
}
