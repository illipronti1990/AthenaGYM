import { BadRequestException, NotFoundException } from '@nestjs/common';
import { REPORT_SOURCES, toCsv, toExcelCsv, type ExportFormat } from '@movvo/sdk-bi';
import type { AuthContext } from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import { refreshAlerts } from './analytics-goals';
import { requireCompanyId, type AnalyticsRuntime } from './analytics.runtime';
import {
  CreateExportDto,
  CreateReportDto,
  CreateScheduleDto,
} from './dto/analytics.dto';
import {
  EXPORT_REQUESTED,
  REPORT_CREATED,
  REPORT_SCHEDULED,
  WAREHOUSE_SYNCED,
} from './events/analytics.events';

export function listReports(rt: AnalyticsRuntime, auth: AuthContext) {
  return rt.repo.listReports(requireCompanyId(auth));
}

export async function getReport(rt: AnalyticsRuntime, auth: AuthContext, id: string) {
  const report = await rt.repo.getReport(requireCompanyId(auth), id);
  if (!report) throw new NotFoundException('report_not_found');
  return report;
}

export async function createReport(
  rt: AnalyticsRuntime,
  user: AuthUser,
  auth: AuthContext,
  dto: CreateReportDto,
) {
  const companyId = requireCompanyId(auth);
  if (!REPORT_SOURCES[dto.source]) throw new BadRequestException('invalid_source');
  const report = await rt.repo.createReport({
    company_id: companyId,
    name: dto.name,
    description: dto.description ?? null,
    source: dto.source,
    fields: dto.fields,
    filters: dto.filters || {},
    group_by: dto.groupBy || [],
    created_by: user.id,
    shared: dto.shared ?? false,
  });
  rt.events.emit(REPORT_CREATED, { companyId, reportId: report.id });
  return report;
}

export async function createExport(
  rt: AnalyticsRuntime,
  user: AuthUser,
  auth: AuthContext,
  dto: CreateExportDto,
) {
  const companyId = requireCompanyId(auth);
  let source = dto.source || 'revenue';
  let fields: string[] = REPORT_SOURCES[source]?.map((f) => f.key) || ['date'];
  if (dto.reportId) {
    const report = await rt.repo.getReport(companyId, dto.reportId);
    if (!report) throw new NotFoundException('report_not_found');
    source = report.source;
    fields = report.fields;
  }

  const job = await rt.repo.createExport({
    company_id: companyId,
    report_id: dto.reportId ?? null,
    requested_by: user.id,
    format: dto.format,
    status: 'processing',
  });

  let rows: Record<string, unknown>[] = [];
  if (source === 'my_students' || source === 'students_mine') {
    fields = [
      'registration_number',
      'full_name',
      'cpf',
      'email',
      'phone',
      'status',
      'plan_name',
      'trainer_name',
      'unit_id',
    ];
    rows = await rt.students.exportMyStudentsRows(auth);
  } else {
    rows = await rt.repo.queryFactRows(source, companyId);
  }
  const format = dto.format as ExportFormat;
  let fileUrl: string | null = null;
  if (format === 'csv') {
    const csv = toCsv(rows, fields);
    fileUrl = `data:text/csv;base64,${Buffer.from(csv).toString('base64')}`;
  } else if (format === 'excel') {
    const csv = toExcelCsv(rows, fields);
    fileUrl = `data:text/csv;charset=utf-8;base64,${Buffer.from(csv).toString('base64')}`;
  } else {
    fileUrl = `stub://pdf/${job.id}`;
  }

  const done = await rt.repo.completeExport(job.id, {
    status: 'done',
    file_url: fileUrl,
    row_count: rows.length,
    completed_at: new Date().toISOString(),
  });

  rt.events.emit(EXPORT_REQUESTED, {
    companyId,
    exportId: done.id,
    format: dto.format,
  });
  return done;
}

export function listExports(rt: AnalyticsRuntime, auth: AuthContext) {
  return rt.repo.listExports(requireCompanyId(auth));
}

export async function createSchedule(
  rt: AnalyticsRuntime,
  auth: AuthContext,
  dto: CreateScheduleDto,
) {
  const companyId = requireCompanyId(auth);
  const report = await rt.repo.getReport(companyId, dto.reportId);
  if (!report) throw new NotFoundException('report_not_found');
  const schedule = await rt.repo.createSchedule({
    company_id: companyId,
    report_id: dto.reportId,
    cron: dto.cron,
    channel: dto.channel || 'email',
    recipients: dto.recipients || [],
    format: dto.format || 'pdf',
    active: true,
  });
  rt.events.emit(REPORT_SCHEDULED, {
    companyId,
    scheduleId: schedule.id,
    reportId: dto.reportId,
    delivery: 'stub_outbox',
  });
  return { ...schedule, delivery: 'stub', note: 'Agendamento persistido — SMTP real fora do escopo G-12' };
}

export function listSchedules(rt: AnalyticsRuntime, auth: AuthContext) {
  return rt.repo.listSchedules(requireCompanyId(auth));
}

export async function syncWarehouse(rt: AnalyticsRuntime, auth: AuthContext) {
  const companyId = requireCompanyId(auth);
  const facts = await rt.repo.upsertDailyFacts(companyId);
  await refreshAlerts(rt, auth);
  rt.events.emit(WAREHOUSE_SYNCED, { companyId, facts });
  return { ok: true, facts };
}

export function reportSources() {
  return REPORT_SOURCES;
}
