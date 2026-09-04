import { daysAgo } from '@movvo/sdk-bi';
import { SupabaseService } from '../supabase/supabase.service';
import { AnalyticsViewsStore } from './analytics-views.store';

export class AnalyticsLookupsStore {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly views: AnalyticsViewsStore,
  ) {}

  private admin() {
    return this.supabase.getAdmin();
  }

  private teacherBenchmark(companyId: string) {
    return this.views.teacherBenchmark(companyId);
  }

  private planBenchmark(companyId: string) {
    return this.views.planBenchmark(companyId);
  }

  async listCampaigns(companyId: string) {
    const { data } = await this.admin()
      .from('campaigns')
      .select('id, name, budget, goal_value, status, starts_at, ends_at')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(50);
    return data || [];
  }

  async listOverdueStudents(companyId: string, limit = 20) {
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await this.admin()
      .from('receivables')
      .select('student_id, amount, due_date, students(full_name)')
      .eq('company_id', companyId)
      .in('status', ['open', 'overdue'])
      .lt('due_date', today)
      .is('deleted_at', null)
      .limit(limit);
    return (data || []).map((r) => {
      const students = (r as Record<string, unknown>).students as { full_name?: string } | null;
      return {
        studentId: String(r.student_id),
        name: students?.full_name || String(r.student_id).slice(0, 8),
        amount: Number(r.amount || 0),
        dueDate: String(r.due_date),
      };
    });
  }

  async studentsWithoutCheckin(companyId: string, days: number) {
    const cutoff = daysAgo(days);
    const { data: students } = await this.admin()
      .from('students')
      .select('id, full_name')
      .eq('company_id', companyId)
      .eq('status', 'active')
      .is('deleted_at', null)
      .limit(100);
    const result: Array<{ id: string; name: string }> = [];
    for (const s of students || []) {
      const { data: last } = await this.admin()
        .from('checkins')
        .select('checked_in_at')
        .eq('company_id', companyId)
        .eq('student_id', String(s.id))
        .is('deleted_at', null)
        .order('checked_in_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!last || String(last.checked_in_at) < `${cutoff}T00:00:00.000Z`) {
        result.push({ id: String(s.id), name: String(s.full_name) });
      }
    }
    return result;
  }

  async topTeacherByStudents(companyId: string) {
    const items = await this.teacherBenchmark(companyId);
    return items[0] || null;
  }

  async topPlan(companyId: string) {
    const items = await this.planBenchmark(companyId);
    return items[0] || null;
  }
}
