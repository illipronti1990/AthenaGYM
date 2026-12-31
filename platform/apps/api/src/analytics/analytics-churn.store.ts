import { daysAgo } from '@movvo/sdk-bi';
import { SupabaseService } from '../supabase/supabase.service';

export class AnalyticsChurnStore {
  constructor(private readonly supabase: SupabaseService) {}

  private admin() {
    return this.supabase.getAdmin();
  }

  async listStudentsForChurn(companyId: string) {
    const { data } = await this.admin()
      .from('students')
      .select('id, full_name, status')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .limit(50);
    return data || [];
  }

  async getLastCheckinsByStudents(companyId: string, studentIds: string[]) {
    if (!studentIds.length) return new Map<string, string>();
    const { data } = await this.admin()
      .from('checkins')
      .select('student_id, created_at')
      .eq('company_id', companyId)
      .in('student_id', studentIds)
      .eq('direction', 'in')
      .order('created_at', { ascending: false });
    const map = new Map<string, string>();
    for (const r of data || []) {
      const sid = String((r as Record<string, unknown>).student_id);
      if (!map.has(sid)) map.set(sid, String((r as Record<string, unknown>).created_at));
    }
    return map;
  }

  async getCheckinCount30dByStudents(companyId: string, studentIds: string[]) {
    if (!studentIds.length) return new Map<string, number>();
    const from = daysAgo(30);
    const { data } = await this.admin()
      .from('checkins')
      .select('student_id')
      .eq('company_id', companyId)
      .in('student_id', studentIds)
      .eq('direction', 'in')
      .gte('created_at', `${from}T00:00:00.000Z`);
    const map = new Map<string, number>();
    for (const r of data || []) {
      const sid = String((r as Record<string, unknown>).student_id);
      map.set(sid, (map.get(sid) || 0) + 1);
    }
    return map;
  }

  async getOverdueCountByStudents(companyId: string, studentIds: string[]) {
    if (!studentIds.length) return new Map<string, number>();
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await this.admin()
      .from('receivables')
      .select('student_id')
      .eq('company_id', companyId)
      .in('student_id', studentIds)
      .lt('due_date', today)
      .in('status', ['open', 'overdue'])
      .is('deleted_at', null);
    const map = new Map<string, number>();
    for (const r of data || []) {
      const sid = String((r as Record<string, unknown>).student_id);
      map.set(sid, (map.get(sid) || 0) + 1);
    }
    return map;
  }

  async getLastAssessmentsByStudents(companyId: string, studentIds: string[]) {
    if (!studentIds.length) return new Map<string, string>();
    const { data } = await this.admin()
      .from('assessments')
      .select('student_id, created_at')
      .eq('company_id', companyId)
      .in('student_id', studentIds)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    const map = new Map<string, string>();
    for (const r of data || []) {
      const sid = String((r as Record<string, unknown>).student_id);
      if (!map.has(sid)) map.set(sid, String((r as Record<string, unknown>).created_at));
    }
    return map;
  }

  async getLastWorkoutsByStudents(companyId: string, studentIds: string[]) {
    if (!studentIds.length) return new Map<string, string>();
    const { data, error } = await this.admin()
      .from('workout_sessions')
      .select('student_id, completed_at')
      .eq('company_id', companyId)
      .in('student_id', studentIds)
      .not('completed_at', 'is', null)
      .order('completed_at', { ascending: false });
    if (error) throw error;
    const map = new Map<string, string>();
    for (const r of data || []) {
      const sid = String((r as Record<string, unknown>).student_id);
      if (!map.has(sid)) map.set(sid, String((r as Record<string, unknown>).completed_at));
    }
    return map;
  }
}
