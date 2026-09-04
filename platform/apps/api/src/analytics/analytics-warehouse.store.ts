import { daysAgo } from '@movvo/sdk-bi';
import { SupabaseService } from '../supabase/supabase.service';
import { AnalyticsOltpStore } from './analytics-oltp.store';

export class AnalyticsWarehouseStore {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly oltp: AnalyticsOltpStore,
  ) {}

  private admin() {
    return this.supabase.getAdmin();
  }

  private oltpPaidRevenue(companyId: string, from: string, to: string, unitId?: string) {
    return this.oltp.oltpPaidRevenue(companyId, from, to, unitId);
  }

  private oltpPaidExpenses(companyId: string, from: string, to: string, unitId?: string) {
    return this.oltp.oltpPaidExpenses(companyId, from, to, unitId);
  }

  private oltpCheckinCount(companyId: string, from: string, to: string, unitId?: string) {
    return this.oltp.oltpCheckinCount(companyId, from, to, unitId);
  }

  private oltpLeadsStats(companyId: string, from: string, to: string) {
    return this.oltp.oltpLeadsStats(companyId, from, to);
  }

  async queryFactRows(source: string, companyId: string) {
    const table =
      source === 'checkins'
        ? 'fact_checkins'
        : source === 'revenue'
          ? 'fact_revenue'
          : source === 'sales'
            ? 'fact_sales'
            : 'fact_workouts';
    try {
      const { data, error } = await this.admin()
        .schema('analytics')
        .from(table)
        .select('*')
        .eq('company_id', companyId)
        .order('date', { ascending: false })
        .limit(500);
      if (error) {
        return this.oltpExportFallback(source, companyId);
      }
      return (data || []) as Record<string, unknown>[];
    } catch {
      return this.oltpExportFallback(source, companyId);
    }
  }

  private async oltpExportFallback(source: string, companyId: string) {
    const today = new Date().toISOString().slice(0, 10);
    const from = daysAgo(30);
    if (source === 'revenue') {
      const gross = await this.oltpPaidRevenue(companyId, from, today);
      const expenses = await this.oltpPaidExpenses(companyId, from, today);
      return [
        {
          date: today,
          gross_revenue: gross,
          net_revenue: gross,
          expenses,
          profit: gross - expenses,
        },
      ];
    }
    if (source === 'checkins') {
      const checkins = await this.oltpCheckinCount(companyId, from, today);
      return [{ date: today, unit_id: null, checkins, duration_minutes: checkins * 60 }];
    }
    if (source === 'sales') {
      const leads = await this.oltpLeadsStats(companyId, from, today);
      return [
        {
          date: today,
          pipeline: 'crm',
          converted: leads.converted > 0,
          amount: 0,
          leads: leads.leads,
        },
      ];
    }
    return [{ date: today, completed: 0, load_kg: 0, calories: 0 }];
  }

  /** Real ETL: aggregate OLTP into analytics facts for last 30 days */
  async upsertDailyFacts(companyId: string) {
    const facts: string[] = [];
    const today = new Date();

    try {
      for (let i = 0; i < 30; i++) {
        const d = new Date(today);
        d.setUTCDate(d.getUTCDate() - i);
        const date = d.toISOString().slice(0, 10);

        const [gross, expenses, checkins] = await Promise.all([
          this.oltpPaidRevenue(companyId, date, date),
          this.oltpPaidExpenses(companyId, date, date),
          this.oltpCheckinCount(companyId, date, date),
        ]);
        const profit = gross - expenses;

        const { data: existingRev, error: revReadErr } = await this.admin()
          .schema('analytics')
          .from('fact_revenue')
          .select('id')
          .eq('company_id', companyId)
          .eq('date', date)
          .is('unit_id', null)
          .maybeSingle();
        if (revReadErr) throw revReadErr;

        if (existingRev) {
          await this.admin()
            .schema('analytics')
            .from('fact_revenue')
            .update({
              gross_revenue: gross,
              net_revenue: gross,
              expenses,
              profit,
            })
            .eq('id', existingRev.id);
        } else {
          await this.admin().schema('analytics').from('fact_revenue').insert({
            date,
            company_id: companyId,
            unit_id: null,
            gross_revenue: gross,
            net_revenue: gross,
            expenses,
            profit,
          });
        }

        const { data: existingCheck } = await this.admin()
          .schema('analytics')
          .from('fact_checkins')
          .select('id')
          .eq('company_id', companyId)
          .eq('date', date)
          .is('unit_id', null)
          .is('student_id', null)
          .maybeSingle();

        if (existingCheck) {
          await this.admin()
            .schema('analytics')
            .from('fact_checkins')
            .update({ checkins, duration_minutes: checkins * 60 })
            .eq('id', existingCheck.id);
        } else {
          await this.admin().schema('analytics').from('fact_checkins').insert({
            date,
            company_id: companyId,
            unit_id: null,
            student_id: null,
            checkins,
            duration_minutes: checkins * 60,
          });
        }

        const leads = await this.oltpLeadsStats(companyId, date, date);
        await this.admin()
          .schema('analytics')
          .from('fact_sales')
          .delete()
          .eq('company_id', companyId)
          .eq('date', date);
        if (leads.leads > 0) {
          await this.admin().schema('analytics').from('fact_sales').insert({
            date,
            company_id: companyId,
            unit_id: null,
            pipeline: 'crm',
            converted: leads.converted > 0,
            amount: 0,
          });
        }
      }

      facts.push('fact_revenue', 'fact_checkins', 'fact_sales');
      return facts;
    } catch {
      // Schema analytics may not be exposed on PostgREST — KPIs still use OLTP fallback.
      return ['oltp_fallback'];
    }
  }
}
