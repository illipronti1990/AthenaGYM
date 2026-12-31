import { daysAgo, deltaPercent } from '@movvo/sdk-bi';
import type { AnalyticsDashboard, ExecutiveDashboard, KpiItem } from '@movvo/shared';
import { SupabaseService } from '../supabase/supabase.service';
import { AnalyticsOltpStore } from './analytics-oltp.store';
import type { PeriodFilter } from './analytics.types';

/** Servers run in UTC: shift to Brasília (UTC-3, no DST) and read the result with getUTC*. */
const gymLocalTime = (iso: string) => new Date(Date.parse(iso) - 3 * 3_600_000);

export class AnalyticsViewsStore {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly oltp: AnalyticsOltpStore,
  ) {}

  private admin() {
    return this.supabase.getAdmin();
  }

  private computeMetrics(companyId: string, filter: PeriodFilter = {}) {
    return this.oltp.computeMetrics(companyId, filter);
  }

  private listKpiDefinitions() {
    return this.oltp.listKpiDefinitions();
  }

  private sumRevenue(companyId: string, from: string, to: string, unitId?: string) {
    return this.oltp.sumRevenue(companyId, from, to, unitId);
  }

  private oltpPaidRevenue(companyId: string, from: string, to: string, unitId?: string) {
    return this.oltp.oltpPaidRevenue(companyId, from, to, unitId);
  }

  private oltpStudentCounts(companyId: string, from: string, to: string) {
    return this.oltp.oltpStudentCounts(companyId, from, to);
  }

  async buildExecutive(companyId: string, filter: PeriodFilter = {}): Promise<ExecutiveDashboard> {
    const m = await this.computeMetrics(companyId, filter);
    return {
      revenue: m.revenueMonth,
      revenueDeltaPct: deltaPercent(m.revenueMonth, m.prevRevenue),
      revenueDay: m.revenueDay,
      revenueMonth: m.revenueMonth,
      revenueYear: m.revenueYear,
      mrr: m.mrr,
      avgTicket: m.avgTicket,
      profit: m.profit,
      profitDeltaPct: deltaPercent(m.profit, m.prevProfit),
      churn: m.churn,
      churnDeltaPct: deltaPercent(m.churn, m.prevChurn),
      delinquency: m.delinquency,
      cashAvailable: Math.round(m.cashAvailable * 100) / 100,
      conversion: m.conversion,
      conversionDeltaPct: deltaPercent(m.conversion, m.prevConversion),
      checkins: m.checkins,
      checkinsDeltaPct: deltaPercent(m.checkins, m.prevCheckins),
      newStudents: m.newStudents,
      cancellations: m.cancellations,
      frequency: m.frequency,
      occupancy: m.occupancy,
      updatedAt: new Date().toISOString(),
    };
  }

  async buildDashboard(companyId: string, filter: PeriodFilter = {}): Promise<AnalyticsDashboard> {
    const executive = await this.buildExecutive(companyId, filter);
    const defs = await this.listKpiDefinitions();
    const m = await this.computeMetrics(companyId, filter);

    const values: Record<string, number> = {
      revenue_daily: m.revenueDay,
      revenue_monthly: m.revenueMonth,
      revenue_yearly: m.revenueYear,
      avg_ticket: m.avgTicket,
      profit: m.profit,
      mrr: m.mrr,
      arr: Math.round(m.mrr * 12 * 100) / 100,
      cash_available: executive.cashAvailable,
      delinquency: m.delinquency,
      delinquency_rate:
        m.delinquencyOpen > 0
          ? Math.round((m.delinquency / m.delinquencyOpen) * 1000) / 10
          : 0,
      cashflow: Math.round((m.revenueMonth - m.expenses) * 100) / 100,
      roi: 0,
      conversion: m.conversion,
      cac: 0,
      ltv: m.avgTicket > 0 ? Math.round(m.avgTicket * 12 * 100) / 100 : 0,
      churn: m.churn,
      leads: m.leads,
      enrollments: m.enrollments,
      cancellations: m.cancellations,
      renewal_rate: Math.max(0, 100 - m.churn),
      checkins: m.checkins,
      frequency: m.frequency,
      occupancy: m.occupancy,
      no_show: 0,
      teachers_active: 0,
      classes_count: 0,
      peak_hour: 0,
      avg_stay_minutes: 0,
      avg_age: 0,
      top_plan: 0,
      revenue_teacher: 0,
      revenue_modality: 0,
      workouts_completed: 0,
      avg_evolution: 0,
      active_users: m.activeStudents,
      engagement_rate: m.frequency > 0 ? Math.min(100, m.frequency * 10) : 0,
    };

    const kpis: KpiItem[] = defs.map((d) => ({
      code: String(d.code),
      name: String(d.name),
      category: String(d.category),
      value: values[String(d.code)] ?? 0,
      unit: String(d.unit),
      deltaPct:
        d.code === 'revenue_monthly'
          ? executive.revenueDeltaPct
          : d.code === 'profit'
            ? executive.profitDeltaPct
            : d.code === 'churn'
              ? executive.churnDeltaPct
              : d.code === 'conversion'
                ? executive.conversionDeltaPct
                : d.code === 'checkins'
                  ? executive.checkinsDeltaPct
                  : d.code === 'cancellations'
                    ? deltaPercent(m.cancellations, m.prevCancellations)
                    : null,
    }));

    const byCategory: Record<string, KpiItem[]> = {};
    for (const k of kpis) {
      byCategory[k.category] = byCategory[k.category] || [];
      byCategory[k.category].push(k);
    }

    return { executive, kpis, byCategory };
  }

  async monthlyRevenueSeries(companyId: string, months = 6): Promise<number[]> {
    const series: number[] = [];
    const now = new Date();
    for (let i = months - 1; i >= 0; i--) {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0));
      const from = start.toISOString().slice(0, 10);
      const to = end.toISOString().slice(0, 10);
      const fact = await this.sumRevenue(companyId, from, to);
      if (fact.gross > 0) series.push(fact.gross);
      else series.push(await this.oltpPaidRevenue(companyId, from, to));
    }
    return series;
  }

  async monthlyCancellationSeries(companyId: string, months = 6): Promise<number[]> {
    const series: number[] = [];
    const now = new Date();
    for (let i = months - 1; i >= 0; i--) {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0));
      const from = start.toISOString().slice(0, 10);
      const to = end.toISOString().slice(0, 10);
      const s = await this.oltpStudentCounts(companyId, from, to);
      series.push(s.cancelled);
    }
    return series;
  }

  async monthlyEnrollmentSeries(companyId: string, months = 6): Promise<number[]> {
    const series: number[] = [];
    const now = new Date();
    for (let i = months - 1; i >= 0; i--) {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 0));
      const from = start.toISOString().slice(0, 10);
      const to = end.toISOString().slice(0, 10);
      const s = await this.oltpStudentCounts(companyId, from, to);
      series.push(s.created);
    }
    return series;
  }

  async checkinHourHeatmap(companyId: string) {
    const from = daysAgo(30);
    const { data } = await this.admin()
      .from('checkins')
      .select('created_at')
      .eq('company_id', companyId)
      .eq('direction', 'in')
      .gte('created_at', `${from}T00:00:00.000Z`);
    const hours = Array.from({ length: 24 }, () => 0);
    for (const r of data || []) {
      const h = gymLocalTime(String(r.created_at)).getUTCHours();
      hours[h] += 1;
    }
    return hours.map((value, hour) => ({
      key: String(hour),
      label: `${String(hour).padStart(2, '0')}h`,
      value,
    }));
  }

  async checkinDayHeatmap(companyId: string) {
    const from = daysAgo(30);
    const { data } = await this.admin()
      .from('checkins')
      .select('created_at')
      .eq('company_id', companyId)
      .eq('direction', 'in')
      .gte('created_at', `${from}T00:00:00.000Z`);
    const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const counts = Array.from({ length: 7 }, () => 0);
    for (const r of data || []) {
      counts[gymLocalTime(String(r.created_at)).getUTCDay()] += 1;
    }
    return counts.map((value, i) => ({ key: String(i), label: days[i], value }));
  }

  async modalityHeatmap(companyId: string) {
    const from = daysAgo(30);
    const { data: schedules } = await this.admin()
      .from('schedules')
      .select('id, title, type')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .gte('start_at', `${from}T00:00:00.000Z`);
    const map = new Map<string, number>();
    for (const s of schedules || []) {
      const key = String(s.type || s.title || 'outro');
      const { count } = await this.admin()
        .from('class_enrollments')
        .select('id', { count: 'exact', head: true })
        .eq('schedule_id', String(s.id))
        .in('status', ['reserved', 'checked_in'])
        .is('deleted_at', null);
      map.set(key, (map.get(key) || 0) + (count || 0));
    }
    return [...map.entries()]
      .map(([key, value]) => ({ key, label: key, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 20);
  }

  async teacherBenchmark(companyId: string) {
    const from = daysAgo(30);
    const { data: schedules } = await this.admin()
      .from('schedules')
      .select('id, teacher_id, title')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .not('teacher_id', 'is', null)
      .gte('start_at', `${from}T00:00:00.000Z`);
    const map = new Map<string, { label: string; value: number }>();
    for (const s of schedules || []) {
      const tid = String(s.teacher_id);
      const { count } = await this.admin()
        .from('class_enrollments')
        .select('id', { count: 'exact', head: true })
        .eq('schedule_id', String(s.id))
        .in('status', ['reserved', 'checked_in'])
        .is('deleted_at', null);
      const prev = map.get(tid) || { label: tid.slice(0, 8), value: 0 };
      prev.value += count || 0;
      map.set(tid, prev);
    }
    return [...map.entries()]
      .map(([id, v]) => ({ id, label: v.label, value: v.value }))
      .sort((a, b) => b.value - a.value)
      .map((item, i) => ({ ...item, rank: i + 1 }));
  }

  async planBenchmark(companyId: string) {
    const { data } = await this.admin()
      .from('enrollments')
      .select('plan_id, plans(name)')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .limit(500);
    const map = new Map<string, { label: string; value: number }>();
    for (const r of data || []) {
      const pid = String((r as Record<string, unknown>).plan_id || 'unknown');
      const plans = (r as Record<string, unknown>).plans as { name?: string } | null;
      const label = plans?.name || pid.slice(0, 8);
      const prev = map.get(pid) || { label, value: 0 };
      prev.value += 1;
      map.set(pid, prev);
    }
    return [...map.entries()]
      .map(([id, v]) => ({ id, label: v.label, value: v.value }))
      .sort((a, b) => b.value - a.value)
      .map((item, i) => ({ ...item, rank: i + 1 }));
  }
}
