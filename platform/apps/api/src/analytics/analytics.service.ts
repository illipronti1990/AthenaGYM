import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  AuthContext,
  BenchmarkResponse,
  BiInsightsResponse,
  CompareResponse,
  ForecastResult,
  HeatmapResponse,
  MovvoAiChatResponse,
} from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import { OperationsService } from '../operations/operations.service';
import { StudentsService } from '../students/students.service';
import { aiChat } from './analytics-ai-chat';
import { aiInsights } from './analytics-ai-insights';
import {
  connectors,
  createGoal,
  listAlerts,
  listGoals,
  markAlertRead,
  refreshAlerts,
} from './analytics-goals';
import { benchmark, commercialInsights, compare, heatmaps } from './analytics-insights';
import {
  buildForecasts,
  listChurnRisk,
  refreshChurnRisk,
  runPredictions,
} from './analytics-predictions';
import {
  createExport,
  createReport,
  createSchedule,
  getReport,
  listExports,
  listReports,
  listSchedules,
  reportSources,
  syncWarehouse,
} from './analytics-reporting';
import { AnalyticsRepository } from './analytics.repository';
import {
  requireCompanyId,
  type AnalyticsRuntime,
} from './analytics.runtime';
import {
  AiChatDto,
  AiInsightsDto,
  CreateExportDto,
  CreateGoalDto,
  CreateReportDto,
  CreateScheduleDto,
  RunPredictionsDto,
} from './dto/analytics.dto';

@Injectable()
export class AnalyticsService {
  private readonly rt: AnalyticsRuntime;

  constructor(
    repo: AnalyticsRepository,
    events: EventEmitter2,
    operations: OperationsService,
    students: StudentsService,
  ) {
    this.rt = { repo, events, operations, students };
  }

  dashboard(auth: AuthContext, from?: string, to?: string, unitId?: string) {
    return this.rt.repo.buildDashboard(requireCompanyId(auth), { from, to, unitId });
  }

  executive(auth: AuthContext, from?: string, to?: string, unitId?: string) {
    return this.rt.repo.buildExecutive(requireCompanyId(auth), { from, to, unitId });
  }

  async kpis(auth: AuthContext, category?: string, from?: string, to?: string, unitId?: string) {
    const dash = await this.rt.repo.buildDashboard(requireCompanyId(auth), { from, to, unitId });
    if (category) return dash.kpis.filter((k) => k.category === category);
    return dash.kpis;
  }

  listPredictions(auth: AuthContext, type?: string) {
    return this.rt.repo.listPredictions(requireCompanyId(auth), type);
  }

  runPredictions(auth: AuthContext, dto: RunPredictionsDto) {
    return runPredictions(this.rt, auth, dto);
  }

  buildForecasts(companyId: string, type?: string): Promise<ForecastResult[]> {
    return buildForecasts(this.rt, companyId, type);
  }

  forecasts(auth: AuthContext, type?: string) {
    return this.buildForecasts(requireCompanyId(auth), type);
  }

  listChurnRisk(auth: AuthContext) {
    return listChurnRisk(this.rt, auth);
  }

  refreshChurnRisk(auth: AuthContext) {
    return refreshChurnRisk(this.rt, auth);
  }

  heatmaps(auth: AuthContext, type = 'hours'): Promise<HeatmapResponse> {
    return heatmaps(this.rt, auth, type);
  }

  compare(
    auth: AuthContext,
    metric = 'revenue',
    period: 'day' | 'month' | 'year' = 'month',
  ): Promise<CompareResponse> {
    return compare(this.rt, auth, metric, period);
  }

  benchmark(auth: AuthContext, dimension = 'teacher'): Promise<BenchmarkResponse> {
    return benchmark(this.rt, auth, dimension);
  }

  commercialInsights(auth: AuthContext) {
    return commercialInsights(this.rt, auth);
  }

  listReports(auth: AuthContext) {
    return listReports(this.rt, auth);
  }

  getReport(auth: AuthContext, id: string) {
    return getReport(this.rt, auth, id);
  }

  createReport(user: AuthUser, auth: AuthContext, dto: CreateReportDto) {
    return createReport(this.rt, user, auth, dto);
  }

  createExport(user: AuthUser, auth: AuthContext, dto: CreateExportDto) {
    return createExport(this.rt, user, auth, dto);
  }

  listExports(auth: AuthContext) {
    return listExports(this.rt, auth);
  }

  createSchedule(auth: AuthContext, dto: CreateScheduleDto) {
    return createSchedule(this.rt, auth, dto);
  }

  listSchedules(auth: AuthContext) {
    return listSchedules(this.rt, auth);
  }

  syncWarehouse(auth: AuthContext) {
    return syncWarehouse(this.rt, auth);
  }

  reportSources() {
    return reportSources();
  }

  aiInsights(auth: AuthContext, dto: AiInsightsDto): Promise<BiInsightsResponse> {
    return aiInsights(this.rt, auth, dto);
  }

  aiChat(auth: AuthContext, dto: AiChatDto): Promise<MovvoAiChatResponse> {
    return aiChat(this.rt, auth, dto);
  }

  listGoals(auth: AuthContext) {
    return listGoals(this.rt, auth);
  }

  createGoal(user: AuthUser, auth: AuthContext, dto: CreateGoalDto) {
    return createGoal(this.rt, user, auth, dto);
  }

  listAlerts(auth: AuthContext) {
    return listAlerts(this.rt, auth);
  }

  markAlertRead(auth: AuthContext, id: string) {
    return markAlertRead(this.rt, auth, id);
  }

  refreshAlerts(auth: AuthContext) {
    return refreshAlerts(this.rt, auth);
  }

  connectors(auth: AuthContext) {
    return connectors(this.rt, auth);
  }
}
