import { Injectable } from '@nestjs/common';
import type {
  AnalyticsDashboard,
  BiAlert,
  BiConnector,
  BiGoal,
  ExecutiveDashboard,
  ExportJob,
  PredictionItem,
  ReportDefinition,
  ReportSchedule,
} from '@movvo/shared';
import { SupabaseService } from '../supabase/supabase.service';
import { mapAlert, mapConnector, mapExport, mapGoal, mapPrediction, mapReport, mapSchedule } from './analytics-mappers';
import { AnalyticsChurnStore } from './analytics-churn.store';
import { AnalyticsEntitiesStore } from './analytics-entities.store';
import { AnalyticsGoalsStore } from './analytics-goals.store';
import { AnalyticsLookupsStore } from './analytics-lookups.store';
import { AnalyticsOltpStore } from './analytics-oltp.store';
import type { PeriodFilter } from './analytics.types';
import { AnalyticsViewsStore } from './analytics-views.store';
import { AnalyticsWarehouseStore } from './analytics-warehouse.store';

export type { PeriodFilter } from './analytics.types';

@Injectable()
export class AnalyticsRepository {
  private readonly oltp: AnalyticsOltpStore;
  private readonly views: AnalyticsViewsStore;
  private readonly lookups: AnalyticsLookupsStore;
  private readonly entities: AnalyticsEntitiesStore;
  private readonly warehouse: AnalyticsWarehouseStore;
  private readonly churn: AnalyticsChurnStore;
  private readonly goals: AnalyticsGoalsStore;

  constructor(private readonly supabase: SupabaseService) {
    this.oltp = new AnalyticsOltpStore(this.supabase);
    this.views = new AnalyticsViewsStore(this.supabase, this.oltp);
    this.lookups = new AnalyticsLookupsStore(this.supabase, this.views);
    this.entities = new AnalyticsEntitiesStore(this.supabase);
    this.warehouse = new AnalyticsWarehouseStore(this.supabase, this.oltp);
    this.churn = new AnalyticsChurnStore(this.supabase);
    this.goals = new AnalyticsGoalsStore(this.supabase);
  }

  mapReport(row: Record<string, unknown>): ReportDefinition {
    return mapReport(row);
  }

  mapExport(row: Record<string, unknown>): ExportJob {
    return mapExport(row);
  }

  mapPrediction(row: Record<string, unknown>): PredictionItem {
    return mapPrediction(row);
  }

  mapSchedule(row: Record<string, unknown>): ReportSchedule {
    return mapSchedule(row);
  }

  mapGoal(row: Record<string, unknown>, currentValue = 0): BiGoal {
    return mapGoal(row, currentValue);
  }

  mapAlert(row: Record<string, unknown>): BiAlert {
    return mapAlert(row);
  }

  mapConnector(row: Record<string, unknown>): BiConnector {
    return mapConnector(row);
  }

  async sumRevenue(companyId: string, from: string, to: string, unitId?: string) {
    return this.oltp.sumRevenue(companyId, from, to, unitId);
  }

  async sumCheckins(companyId: string, from: string, to: string, unitId?: string) {
    return this.oltp.sumCheckins(companyId, from, to, unitId);
  }

  async salesStats(companyId: string, from: string, to: string) {
    return this.oltp.salesStats(companyId, from, to);
  }

  async listKpiDefinitions() {
    return this.oltp.listKpiDefinitions();
  }

  async oltpPaidRevenue(companyId: string, from: string, to: string, unitId?: string) {
    return this.oltp.oltpPaidRevenue(companyId, from, to, unitId);
  }

  async oltpPaidExpenses(companyId: string, from: string, to: string, unitId?: string) {
    return this.oltp.oltpPaidExpenses(companyId, from, to, unitId);
  }

  async oltpOpenReceivables(companyId: string, unitId?: string) {
    return this.oltp.oltpOpenReceivables(companyId, unitId);
  }

  async oltpMrr(companyId: string) {
    return this.oltp.oltpMrr(companyId);
  }

  async oltpCheckinCount(companyId: string, from: string, to: string, unitId?: string) {
    return this.oltp.oltpCheckinCount(companyId, from, to, unitId);
  }

  async oltpStudentCounts(companyId: string, from: string, to: string) {
    return this.oltp.oltpStudentCounts(companyId, from, to);
  }

  async oltpLeadsStats(companyId: string, from: string, to: string) {
    return this.oltp.oltpLeadsStats(companyId, from, to);
  }

  async oltpOccupancy(companyId: string, from: string, to: string) {
    return this.oltp.oltpOccupancy(companyId, from, to);
  }

  async computeMetrics(companyId: string, filter: PeriodFilter = {}) {
    return this.oltp.computeMetrics(companyId, filter);
  }

  async buildExecutive(companyId: string, filter: PeriodFilter = {}): Promise<ExecutiveDashboard> {
    return this.views.buildExecutive(companyId, filter);
  }

  async buildDashboard(companyId: string, filter: PeriodFilter = {}): Promise<AnalyticsDashboard> {
    return this.views.buildDashboard(companyId, filter);
  }

  async monthlyRevenueSeries(companyId: string, months = 6): Promise<number[]> {
    return this.views.monthlyRevenueSeries(companyId, months);
  }

  async monthlyCancellationSeries(companyId: string, months = 6): Promise<number[]> {
    return this.views.monthlyCancellationSeries(companyId, months);
  }

  async monthlyEnrollmentSeries(companyId: string, months = 6): Promise<number[]> {
    return this.views.monthlyEnrollmentSeries(companyId, months);
  }

  async checkinHourHeatmap(companyId: string) {
    return this.views.checkinHourHeatmap(companyId);
  }

  async checkinDayHeatmap(companyId: string) {
    return this.views.checkinDayHeatmap(companyId);
  }

  async modalityHeatmap(companyId: string) {
    return this.views.modalityHeatmap(companyId);
  }

  async teacherBenchmark(companyId: string) {
    return this.views.teacherBenchmark(companyId);
  }

  async planBenchmark(companyId: string) {
    return this.views.planBenchmark(companyId);
  }

  async listCampaigns(companyId: string) {
    return this.lookups.listCampaigns(companyId);
  }

  async listOverdueStudents(companyId: string, limit = 20) {
    return this.lookups.listOverdueStudents(companyId, limit);
  }

  async studentsWithoutCheckin(companyId: string, days: number) {
    return this.lookups.studentsWithoutCheckin(companyId, days);
  }

  async topTeacherByStudents(companyId: string) {
    return this.lookups.topTeacherByStudents(companyId);
  }

  async topPlan(companyId: string) {
    return this.lookups.topPlan(companyId);
  }

  async listPredictions(companyId: string, type?: string) {
    return this.entities.listPredictions(companyId, type);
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
    return this.entities.insertPredictions(rows);
  }

  async listReports(companyId: string) {
    return this.entities.listReports(companyId);
  }

  async getReport(companyId: string, id: string) {
    return this.entities.getReport(companyId, id);
  }

  async createReport(row: Record<string, unknown>) {
    return this.entities.createReport(row);
  }

  async createExport(row: Record<string, unknown>) {
    return this.entities.createExport(row);
  }

  async completeExport(id: string, patch: Record<string, unknown>) {
    return this.entities.completeExport(id, patch);
  }

  async listExports(companyId: string) {
    return this.entities.listExports(companyId);
  }

  async createSchedule(row: Record<string, unknown>) {
    return this.entities.createSchedule(row);
  }

  async listSchedules(companyId: string) {
    return this.entities.listSchedules(companyId);
  }

  async queryFactRows(source: string, companyId: string) {
    return this.warehouse.queryFactRows(source, companyId);
  }

  async upsertDailyFacts(companyId: string) {
    return this.warehouse.upsertDailyFacts(companyId);
  }

  async listStudentsForChurn(companyId: string) {
    return this.churn.listStudentsForChurn(companyId);
  }

  async getLastCheckinsByStudents(companyId: string, studentIds: string[]) {
    return this.churn.getLastCheckinsByStudents(companyId, studentIds);
  }

  async getCheckinCount30dByStudents(companyId: string, studentIds: string[]) {
    return this.churn.getCheckinCount30dByStudents(companyId, studentIds);
  }

  async getOverdueCountByStudents(companyId: string, studentIds: string[]) {
    return this.churn.getOverdueCountByStudents(companyId, studentIds);
  }

  async getLastAssessmentsByStudents(companyId: string, studentIds: string[]) {
    return this.churn.getLastAssessmentsByStudents(companyId, studentIds);
  }

  async getLastWorkoutsByStudents(companyId: string, studentIds: string[]) {
    return this.churn.getLastWorkoutsByStudents(companyId, studentIds);
  }

  async listGoals(companyId: string) {
    return this.goals.listGoals(companyId);
  }

  async createGoal(row: Record<string, unknown>) {
    return this.goals.createGoal(row);
  }

  async listAlerts(companyId: string) {
    return this.goals.listAlerts(companyId);
  }

  async insertAlerts(rows: Record<string, unknown>[]) {
    return this.goals.insertAlerts(rows);
  }

  async markAlertRead(companyId: string, id: string) {
    return this.goals.markAlertRead(companyId, id);
  }

  async listConnectors(companyId: string) {
    return this.goals.listConnectors(companyId);
  }

  async ensureConnectors(companyId: string) {
    return this.goals.ensureConnectors(companyId);
  }

  async fullSchedulesToday(companyId: string) {
    return this.goals.fullSchedulesToday(companyId);
  }
}
