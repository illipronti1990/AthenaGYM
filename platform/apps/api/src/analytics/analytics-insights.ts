import { campaignRoi, campaignStars, deltaPercent } from '@movvo/sdk-bi';
import type { AuthContext, BenchmarkResponse, CompareResponse, HeatmapResponse } from '@movvo/shared';
import { requireCompanyId, type AnalyticsRuntime } from './analytics.runtime';

export async function heatmaps(
  rt: AnalyticsRuntime,
  auth: AuthContext,
  type = 'hours',
): Promise<HeatmapResponse> {
  const companyId = requireCompanyId(auth);
  if (type === 'equipment' || type === 'equipments') {
    return {
      type: 'equipment',
      available: false,
      reason: 'integration_required',
      cells: [],
    };
  }
  if (type === 'days') {
    return { type: 'days', available: true, cells: await rt.repo.checkinDayHeatmap(companyId) };
  }
  if (type === 'modalities') {
    return {
      type: 'modalities',
      available: true,
      cells: await rt.repo.modalityHeatmap(companyId),
    };
  }
  return { type: 'hours', available: true, cells: await rt.repo.checkinHourHeatmap(companyId) };
}

export async function compare(
  rt: AnalyticsRuntime,
  auth: AuthContext,
  metric = 'revenue',
  period: 'day' | 'month' | 'year' = 'month',
): Promise<CompareResponse> {
  const companyId = requireCompanyId(auth);
  const m = await rt.repo.computeMetrics(companyId);
  const today = new Date().toISOString().slice(0, 10);

  if (metric === 'teacher') {
    const items = await rt.repo.teacherBenchmark(companyId);
    return {
      metric,
      period,
      current: items[0]?.value || 0,
      previous: items[1]?.value || 0,
      deltaPct: deltaPercent(items[0]?.value || 0, items[1]?.value || 0),
      series: items.slice(0, 10).map((t) => ({
        label: t.label,
        current: t.value,
        previous: 0,
      })),
    };
  }

  if (metric === 'plan') {
    const items = await rt.repo.planBenchmark(companyId);
    return {
      metric,
      period,
      current: items[0]?.value || 0,
      previous: items[1]?.value || 0,
      deltaPct: deltaPercent(items[0]?.value || 0, items[1]?.value || 0),
      series: items.slice(0, 10).map((t) => ({
        label: t.label,
        current: t.value,
        previous: 0,
      })),
    };
  }

  if (metric === 'unit') {
    return {
      metric,
      period,
      current: m.revenueMonth,
      previous: m.prevRevenue,
      deltaPct: deltaPercent(m.revenueMonth, m.prevRevenue),
      note: 'multi-unit em breve',
    };
  }

  let current = m.revenueMonth;
  let previous = m.prevRevenue;
  if (metric === 'checkins') {
    current = m.checkins;
    previous = m.prevCheckins;
  } else if (metric === 'churn') {
    current = m.churn;
    previous = m.prevChurn;
  } else if (metric === 'cancellations') {
    current = m.cancellations;
    previous = m.prevCancellations;
  } else if (period === 'day') {
    current = m.revenueDay;
    previous = await rt.repo.oltpPaidRevenue(companyId, today, today);
  } else if (period === 'year') {
    current = m.revenueYear;
    previous = m.prevRevenue * 12;
  }

  return {
    metric,
    period,
    current,
    previous,
    deltaPct: deltaPercent(current, previous),
  };
}

export async function commercialInsights(rt: AnalyticsRuntime, auth: AuthContext) {
  const companyId = requireCompanyId(auth);
  const campaigns = await rt.repo.listCampaigns(companyId);
  return campaigns.map((c) => {
    const budget = Number(c.budget || 0);
    const goal = Number(c.goal_value || 0);
    const attributed = goal > 0 ? goal : budget > 0 ? budget * 2.5 : 0;
    const roi = campaignRoi(attributed, budget);
    const score = budget > 0 ? Math.min(1, attributed / (budget * 3)) : goal > 0 ? 0.5 : 0.2;
    return {
      campaignId: String(c.id),
      name: String(c.name),
      roiPct: roi,
      score: Math.round(score * 1000) / 1000,
      stars: campaignStars(roi, score),
      recommendation:
        roi != null && roi >= 100
          ? 'Melhor campanha — replique público e horário.'
          : 'Ajuste público-alvo ou orçamento para melhorar ROI.',
      note: budget <= 0 ? 'Sem budget cadastrado — score relativo heurístico' : undefined,
    };
  });
}

export async function benchmark(
  rt: AnalyticsRuntime,
  auth: AuthContext,
  dimension = 'teacher',
): Promise<BenchmarkResponse> {
  const companyId = requireCompanyId(auth);
  if (dimension === 'plan') {
    return { dimension, items: await rt.repo.planBenchmark(companyId) };
  }
  if (dimension === 'modality' || dimension === 'hour') {
    const cells =
      dimension === 'hour'
        ? await rt.repo.checkinHourHeatmap(companyId)
        : await rt.repo.modalityHeatmap(companyId);
    return {
      dimension,
      items: cells
        .sort((a, b) => b.value - a.value)
        .map((c, i) => ({ id: c.key, label: c.label, value: c.value, rank: i + 1 })),
    };
  }
  if (dimension === 'campaign') {
    const commercial = await commercialInsights(rt, auth);
    return {
      dimension,
      items: commercial.map((c, i) => ({
        id: c.campaignId,
        label: c.name,
        value: c.roiPct ?? c.score * 100,
        rank: i + 1,
      })),
    };
  }
  return { dimension: 'teacher', items: await rt.repo.teacherBenchmark(companyId) };
}
