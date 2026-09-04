import {
  averageTicket,
  churnRate,
  conversionRate,
  daysAgo,
  startOfMonth,
  startOfYear,
} from '@movvo/sdk-bi';
import { SupabaseService } from '../supabase/supabase.service';
import type { PeriodFilter } from './analytics.types';

export class AnalyticsOltpStore {
  constructor(private readonly supabase: SupabaseService) {}

  private admin() {
    return this.supabase.getAdmin();
  }

  async sumRevenue(companyId: string, from: string, to: string, unitId?: string) {
    let q = this.admin()
      .schema('analytics')
      .from('fact_revenue')
      .select('gross_revenue, net_revenue, expenses, profit')
      .eq('company_id', companyId)
      .gte('date', from)
      .lte('date', to);
    if (unitId) q = q.eq('unit_id', unitId);
    const { data } = await q;
    const rows = data || [];
    return rows.reduce(
      (acc, r) => {
        acc.gross += Number(r.gross_revenue || 0);
        acc.net += Number(r.net_revenue || 0);
        acc.expenses += Number(r.expenses || 0);
        acc.profit += Number(r.profit || 0);
        return acc;
      },
      { gross: 0, net: 0, expenses: 0, profit: 0 },
    );
  }

  async sumCheckins(companyId: string, from: string, to: string, unitId?: string) {
    let q = this.admin()
      .schema('analytics')
      .from('fact_checkins')
      .select('checkins, duration_minutes')
      .eq('company_id', companyId)
      .gte('date', from)
      .lte('date', to)
      .is('student_id', null);
    if (unitId) q = q.eq('unit_id', unitId);
    const { data } = await q;
    return (data || []).reduce(
      (acc, r) => {
        acc.checkins += Number(r.checkins || 0);
        acc.minutes += Number(r.duration_minutes || 0);
        return acc;
      },
      { checkins: 0, minutes: 0 },
    );
  }

  async salesStats(companyId: string, from: string, to: string) {
    const { data } = await this.admin()
      .schema('analytics')
      .from('fact_sales')
      .select('converted, amount')
      .eq('company_id', companyId)
      .gte('date', from)
      .lte('date', to);
    const rows = data || [];
    const leads = rows.length;
    const converted = rows.filter((r) => r.converted).length;
    const amount = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
    return { leads, converted, amount };
  }

  async listKpiDefinitions() {
    const { data } = await this.admin()
      .from('kpi_definitions')
      .select('*')
      .is('company_id', null)
      .order('category');
    return data || [];
  }

  /** Paid receivables in range (OLTP) */
  async oltpPaidRevenue(companyId: string, from: string, to: string, unitId?: string) {
    let q = this.admin()
      .from('receivables')
      .select('amount, discount, interest, fine, unit_id, paid_at')
      .eq('company_id', companyId)
      .eq('status', 'paid')
      .is('deleted_at', null)
      .gte('paid_at', `${from}T00:00:00.000Z`)
      .lte('paid_at', `${to}T23:59:59.999Z`);
    if (unitId) q = q.eq('unit_id', unitId);
    const { data } = await q;
    return (data || []).reduce((s, r) => {
      const amt =
        Number(r.amount || 0) - Number(r.discount || 0) + Number(r.interest || 0) + Number(r.fine || 0);
      return s + amt;
    }, 0);
  }

  async oltpPaidExpenses(companyId: string, from: string, to: string, unitId?: string) {
    let q = this.admin()
      .from('payables')
      .select('amount, unit_id, paid_at')
      .eq('company_id', companyId)
      .eq('status', 'paid')
      .is('deleted_at', null)
      .gte('paid_at', `${from}T00:00:00.000Z`)
      .lte('paid_at', `${to}T23:59:59.999Z`);
    if (unitId) q = q.eq('unit_id', unitId);
    const { data } = await q;
    return (data || []).reduce((s, r) => s + Number(r.amount || 0), 0);
  }

  async oltpOpenReceivables(companyId: string, unitId?: string) {
    const today = new Date().toISOString().slice(0, 10);
    let q = this.admin()
      .from('receivables')
      .select('amount, due_date, status')
      .eq('company_id', companyId)
      .in('status', ['open', 'overdue'])
      .is('deleted_at', null);
    if (unitId) q = q.eq('unit_id', unitId);
    const { data } = await q;
    let open = 0;
    let overdue = 0;
    for (const r of data || []) {
      const amt = Number(r.amount || 0);
      open += amt;
      if (String(r.due_date) < today || r.status === 'overdue') overdue += amt;
    }
    return { open, overdue };
  }

  async oltpMrr(companyId: string) {
    const { data } = await this.admin()
      .from('subscriptions')
      .select('amount')
      .eq('company_id', companyId)
      .eq('status', 'active')
      .is('deleted_at', null);
    return (data || []).reduce((s, r) => s + Number(r.amount || 0), 0);
  }

  async oltpCheckinCount(companyId: string, from: string, to: string, unitId?: string) {
    let q = this.admin()
      .from('checkins')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .gte('checked_in_at', `${from}T00:00:00.000Z`)
      .lte('checked_in_at', `${to}T23:59:59.999Z`);
    if (unitId) q = q.eq('unit_id', unitId);
    const { count } = await q;
    return count || 0;
  }

  async oltpStudentCounts(companyId: string, from: string, to: string) {
    const { count: active } = await this.admin()
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('status', 'active')
      .is('deleted_at', null);

    const { count: created } = await this.admin()
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .gte('created_at', `${from}T00:00:00.000Z`)
      .lte('created_at', `${to}T23:59:59.999Z`);

    const { count: cancelled } = await this.admin()
      .from('enrollments')
      .select('id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('status', 'cancelled')
      .is('deleted_at', null)
      .gte('updated_at', `${from}T00:00:00.000Z`)
      .lte('updated_at', `${to}T23:59:59.999Z`);

    return { active: active || 0, created: created || 0, cancelled: cancelled || 0 };
  }

  async oltpLeadsStats(companyId: string, from: string, to: string) {
    const { data } = await this.admin()
      .from('leads')
      .select('id, status, student_id, created_at')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .gte('created_at', `${from}T00:00:00.000Z`)
      .lte('created_at', `${to}T23:59:59.999Z`);
    const rows = data || [];
    const converted = rows.filter((r) => r.student_id || r.status === 'won' || r.status === 'converted').length;
    return { leads: rows.length, converted };
  }

  async oltpOccupancy(companyId: string, from: string, to: string) {
    const { data: schedules } = await this.admin()
      .from('schedules')
      .select('id, max_capacity')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .gte('start_at', `${from}T00:00:00.000Z`)
      .lte('start_at', `${to}T23:59:59.999Z`);
    const list = schedules || [];
    if (!list.length) return 0;
    let reserved = 0;
    let capacity = 0;
    for (const s of list) {
      capacity += Number(s.max_capacity || 0);
      const { count } = await this.admin()
        .from('class_enrollments')
        .select('id', { count: 'exact', head: true })
        .eq('schedule_id', String(s.id))
        .in('status', ['reserved', 'checked_in'])
        .is('deleted_at', null);
      reserved += count || 0;
    }
    if (capacity <= 0) return 0;
    return Math.round((reserved / capacity) * 1000) / 10;
  }

  async computeMetrics(companyId: string, filter: PeriodFilter = {}) {
    const today = new Date().toISOString().slice(0, 10);
    const monthStart = startOfMonth();
    const yearStart = startOfYear();
    const prevMonthStart = startOfMonth(new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - 1, 1)));
    const prevMonthEnd = daysAgo(new Date().getUTCDate(), new Date());
    const unitId = filter.unitId;

    const from = filter.from || monthStart;
    const to = filter.to || today;

    const [
      factMonth,
      factPrev,
      factDay,
      factYear,
      oltpDay,
      oltpMonth,
      oltpYear,
      oltpPrevMonth,
      expMonth,
      expPrev,
      mrr,
      delinquency,
      checkinsMonth,
      checkinsPrev,
      students,
      studentsPrev,
      leads,
      leadsPrev,
      occupancy,
      checkinsFact,
    ] = await Promise.all([
      this.sumRevenue(companyId, monthStart, today, unitId),
      this.sumRevenue(companyId, prevMonthStart, prevMonthEnd, unitId),
      this.sumRevenue(companyId, today, today, unitId),
      this.sumRevenue(companyId, yearStart, today, unitId),
      this.oltpPaidRevenue(companyId, today, today, unitId),
      this.oltpPaidRevenue(companyId, monthStart, today, unitId),
      this.oltpPaidRevenue(companyId, yearStart, today, unitId),
      this.oltpPaidRevenue(companyId, prevMonthStart, prevMonthEnd, unitId),
      this.oltpPaidExpenses(companyId, monthStart, today, unitId),
      this.oltpPaidExpenses(companyId, prevMonthStart, prevMonthEnd, unitId),
      this.oltpMrr(companyId),
      this.oltpOpenReceivables(companyId, unitId),
      this.oltpCheckinCount(companyId, monthStart, today, unitId),
      this.oltpCheckinCount(companyId, prevMonthStart, prevMonthEnd, unitId),
      this.oltpStudentCounts(companyId, monthStart, today),
      this.oltpStudentCounts(companyId, prevMonthStart, prevMonthEnd),
      this.oltpLeadsStats(companyId, monthStart, today),
      this.oltpLeadsStats(companyId, prevMonthStart, prevMonthEnd),
      this.oltpOccupancy(companyId, monthStart, today),
      this.sumCheckins(companyId, monthStart, today, unitId),
    ]);

    const revenueDay = factDay.gross > 0 ? factDay.gross : oltpDay;
    const revenueMonth = factMonth.gross > 0 ? factMonth.gross : oltpMonth;
    const revenueYear = factYear.gross > 0 ? factYear.gross : oltpYear;
    const prevRevenue = factPrev.gross > 0 ? factPrev.gross : oltpPrevMonth;
    const expenses = factMonth.expenses > 0 ? factMonth.expenses : expMonth;
    const prevExpenses = factPrev.expenses > 0 ? factPrev.expenses : expPrev;
    const profit = revenueMonth - expenses;
    const prevProfit = prevRevenue - prevExpenses;
    const checkins = checkinsFact.checkins > 0 ? checkinsFact.checkins : checkinsMonth;
    const frequency =
      students.active > 0 ? Math.round((checkins / students.active) * 10) / 10 : 0;
    const avgTicket = averageTicket(revenueMonth, Math.max(1, students.created || leads.converted || 1));
    const churn = churnRate(students.cancelled, Math.max(1, students.active + students.cancelled));
    const prevChurn = churnRate(
      studentsPrev.cancelled,
      Math.max(1, studentsPrev.active + studentsPrev.cancelled),
    );
    const conversion = conversionRate(leads.converted, leads.leads);
    const prevConversion = conversionRate(leadsPrev.converted, leadsPrev.leads);
    const cashAvailable = revenueMonth - expenses - delinquency.overdue * 0.1;

    return {
      revenueDay,
      revenueMonth,
      revenueYear,
      prevRevenue,
      mrr,
      avgTicket,
      profit,
      prevProfit,
      churn,
      prevChurn,
      delinquency: delinquency.overdue,
      delinquencyOpen: delinquency.open,
      cashAvailable,
      conversion,
      prevConversion,
      checkins,
      prevCheckins: checkinsPrev,
      newStudents: students.created,
      cancellations: students.cancelled,
      prevCancellations: studentsPrev.cancelled,
      frequency,
      occupancy,
      activeStudents: students.active,
      leads: leads.leads,
      enrollments: leads.converted || students.created,
      expenses,
      from,
      to,
    };
  }
}
