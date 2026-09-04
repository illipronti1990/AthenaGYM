import type { BiAlert, BiConnector } from '@movvo/shared';
import { SupabaseService } from '../supabase/supabase.service';
import { mapAlert, mapConnector } from './analytics-mappers';

export class AnalyticsGoalsStore {
  constructor(private readonly supabase: SupabaseService) {}

  private admin() {
    return this.supabase.getAdmin();
  }

  private mapAlert(row: Record<string, unknown>): BiAlert {
    return mapAlert(row);
  }

  private mapConnector(row: Record<string, unknown>): BiConnector {
    return mapConnector(row);
  }

  async listGoals(companyId: string) {
    const { data, error } = await this.admin()
      .from('bi_goals')
      .select('*')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .order('period_end', { ascending: false });
    if (error) {
      if (String(error.message || '').includes('bi_goals') || error.code === '42P01' || error.code === 'PGRST205') {
        return [];
      }
      throw error;
    }
    return data || [];
  }

  async createGoal(row: Record<string, unknown>) {
    const { data, error } = await this.admin().from('bi_goals').insert(row).select('*').single();
    if (error) throw error;
    return data as Record<string, unknown>;
  }

  async listAlerts(companyId: string) {
    const { data, error } = await this.admin()
      .from('bi_alerts')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) {
      if (String(error.message || '').includes('bi_alerts') || error.code === '42P01' || error.code === 'PGRST205') {
        return [];
      }
      throw error;
    }
    return (data || []).map((r) => this.mapAlert(r as Record<string, unknown>));
  }

  async insertAlerts(rows: Record<string, unknown>[]) {
    if (!rows.length) return [];
    const { data, error } = await this.admin().from('bi_alerts').insert(rows).select('*');
    if (error) {
      if (String(error.message || '').includes('bi_alerts') || error.code === '42P01' || error.code === 'PGRST205') {
        return [];
      }
      throw error;
    }
    return (data || []).map((r) => this.mapAlert(r as Record<string, unknown>));
  }

  async markAlertRead(companyId: string, id: string) {
    const { data, error } = await this.admin()
      .from('bi_alerts')
      .update({ read_at: new Date().toISOString() })
      .eq('company_id', companyId)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    return data ? this.mapAlert(data as Record<string, unknown>) : null;
  }

  async listConnectors(companyId: string) {
    const { data, error } = await this.admin()
      .from('bi_export_connectors')
      .select('*')
      .eq('company_id', companyId);
    if (error) {
      if (
        String(error.message || '').includes('bi_export_connectors') ||
        error.code === '42P01' ||
        error.code === 'PGRST205'
      ) {
        return [];
      }
      throw error;
    }
    return (data || []).map((r) => this.mapConnector(r as Record<string, unknown>));
  }

  async ensureConnectors(companyId: string) {
    try {
      const existing = await this.listConnectors(companyId);
      const providers = ['powerbi', 'looker'];
      for (const provider of providers) {
        if (!existing.find((c) => c.provider === provider)) {
          const { error } = await this.admin().from('bi_export_connectors').insert({
            company_id: companyId,
            provider,
            status: 'not_configured',
            config: { llm: 'not_configured', note: 'Stub G-12 — configure OAuth later' },
          });
          if (error) throw error;
        }
      }
      return this.listConnectors(companyId);
    } catch {
      return [
        {
          id: 'stub-powerbi',
          companyId,
          provider: 'powerbi',
          status: 'not_configured',
          config: { note: 'Apply migration 20260806_0002_bi_g12.sql' },
          lastSyncAt: null,
        },
        {
          id: 'stub-looker',
          companyId,
          provider: 'looker',
          status: 'not_configured',
          config: { note: 'Apply migration 20260806_0002_bi_g12.sql' },
          lastSyncAt: null,
        },
      ];
    }
  }

  async fullSchedulesToday(companyId: string) {
    const today = new Date().toISOString().slice(0, 10);
    const { data: schedules } = await this.admin()
      .from('schedules')
      .select('id, title, max_capacity, teacher_id')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .gte('start_at', `${today}T00:00:00.000Z`)
      .lte('start_at', `${today}T23:59:59.999Z`);
    const full: Array<{ id: string; title: string; occupancy: number }> = [];
    const teacherLoad = new Map<string, number>();
    for (const s of schedules || []) {
      const { count } = await this.admin()
        .from('class_enrollments')
        .select('id', { count: 'exact', head: true })
        .eq('schedule_id', String(s.id))
        .in('status', ['reserved', 'checked_in'])
        .is('deleted_at', null);
      const cap = Number(s.max_capacity || 1);
      const occ = Math.round(((count || 0) / cap) * 1000) / 10;
      if (occ >= 95) full.push({ id: String(s.id), title: String(s.title), occupancy: occ });
      if (s.teacher_id) {
        const tid = String(s.teacher_id);
        teacherLoad.set(tid, (teacherLoad.get(tid) || 0) + 1);
      }
    }
    const overloaded = [...teacherLoad.entries()].filter(([, n]) => n >= 6).map(([id, n]) => ({ id, count: n }));
    return { full, overloaded };
  }
}
