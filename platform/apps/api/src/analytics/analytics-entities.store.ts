import type { ExportJob, PredictionItem, ReportDefinition, ReportSchedule } from '@movvo/shared';
import { SupabaseService } from '../supabase/supabase.service';
import { mapExport, mapPrediction, mapReport, mapSchedule } from './analytics-mappers';

export class AnalyticsEntitiesStore {
  constructor(private readonly supabase: SupabaseService) {}

  private admin() {
    return this.supabase.getAdmin();
  }

  private mapReport(row: Record<string, unknown>): ReportDefinition {
    return mapReport(row);
  }

  private mapExport(row: Record<string, unknown>): ExportJob {
    return mapExport(row);
  }

  private mapPrediction(row: Record<string, unknown>): PredictionItem {
    return mapPrediction(row);
  }

  private mapSchedule(row: Record<string, unknown>): ReportSchedule {
    return mapSchedule(row);
  }

  async listPredictions(companyId: string, type?: string) {
    let q = this.admin()
      .from('predictions')
      .select('*')
      .eq('company_id', companyId)
      .order('score', { ascending: false })
      .limit(100);
    if (type) q = q.eq('prediction_type', type);
    const { data, error } = await q;
    if (error) throw error;
    return (data || []).map((r) => this.mapPrediction(r as Record<string, unknown>));
  }

  async insertPredictions(
    rows: Array<{
      company_id: string;
      entity_type: string;
      entity_id: string;
      prediction_type: string;
      score: number;
      label: string;
      recommendation: string;
      features: Record<string, unknown>;
    }>,
  ) {
    if (!rows.length) return [];
    const { data, error } = await this.admin().from('predictions').insert(rows).select('*');
    if (error) throw error;
    return (data || []).map((r) => this.mapPrediction(r as Record<string, unknown>));
  }

  async listReports(companyId: string) {
    const { data, error } = await this.admin()
      .from('report_definitions')
      .select('*')
      .eq('company_id', companyId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((r) => this.mapReport(r as Record<string, unknown>));
  }

  async getReport(companyId: string, id: string) {
    const { data, error } = await this.admin()
      .from('report_definitions')
      .select('*')
      .eq('company_id', companyId)
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    if (error) throw error;
    return data ? this.mapReport(data as Record<string, unknown>) : null;
  }

  async createReport(row: Record<string, unknown>) {
    const { data, error } = await this.admin()
      .from('report_definitions')
      .insert(row)
      .select('*')
      .single();
    if (error) throw error;
    return this.mapReport(data as Record<string, unknown>);
  }

  async createExport(row: Record<string, unknown>) {
    const { data, error } = await this.admin().from('export_jobs').insert(row).select('*').single();
    if (error) throw error;
    return this.mapExport(data as Record<string, unknown>);
  }

  async completeExport(id: string, patch: Record<string, unknown>) {
    const { data, error } = await this.admin()
      .from('export_jobs')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;
    return this.mapExport(data as Record<string, unknown>);
  }

  async listExports(companyId: string) {
    const { data, error } = await this.admin()
      .from('export_jobs')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    return (data || []).map((r) => this.mapExport(r as Record<string, unknown>));
  }

  async createSchedule(row: Record<string, unknown>) {
    const { data, error } = await this.admin()
      .from('report_schedules')
      .insert(row)
      .select('*')
      .single();
    if (error) throw error;
    return this.mapSchedule(data as Record<string, unknown>);
  }

  async listSchedules(companyId: string) {
    const { data, error } = await this.admin()
      .from('report_schedules')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map((r) => this.mapSchedule(r as Record<string, unknown>));
  }
}
