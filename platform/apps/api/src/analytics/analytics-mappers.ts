import { progressPct } from '@movvo/sdk-bi';
import type {
  BiAlert,
  BiConnector,
  BiGoal,
  ExportJob,
  PredictionItem,
  ReportDefinition,
  ReportSchedule,
} from '@movvo/shared';

export function mapReport(row: Record<string, unknown>): ReportDefinition {
    return {
      id: String(row.id),
      companyId: String(row.company_id),
      name: String(row.name),
      description: row.description ? String(row.description) : null,
      source: String(row.source),
      fields: (row.fields as string[]) || [],
      filters: (row.filters as Record<string, unknown>) || {},
      groupBy: (row.group_by as string[]) || [],
      shared: Boolean(row.shared),
      createdAt: String(row.created_at),
    };
  }

export function mapExport(row: Record<string, unknown>): ExportJob {
    return {
      id: String(row.id),
      companyId: String(row.company_id),
      reportId: row.report_id ? String(row.report_id) : null,
      format: String(row.format),
      status: String(row.status),
      fileUrl: row.file_url ? String(row.file_url) : null,
      rowCount: row.row_count != null ? Number(row.row_count) : null,
      createdAt: String(row.created_at),
      completedAt: row.completed_at ? String(row.completed_at) : null,
    };
  }

export function mapPrediction(row: Record<string, unknown>): PredictionItem {
    return {
      id: String(row.id),
      entityType: String(row.entity_type),
      entityId: String(row.entity_id),
      predictionType: String(row.prediction_type),
      score: Number(row.score),
      label: row.label ? String(row.label) : null,
      recommendation: row.recommendation ? String(row.recommendation) : null,
      features: (row.features as Record<string, unknown>) || {},
      createdAt: String(row.created_at),
    };
  }

export function mapSchedule(row: Record<string, unknown>): ReportSchedule {
    return {
      id: String(row.id),
      reportId: String(row.report_id),
      cron: String(row.cron),
      channel: String(row.channel),
      format: String(row.format),
      active: Boolean(row.active),
      lastRunAt: row.last_run_at ? String(row.last_run_at) : null,
    };
  }

export function mapGoal(row: Record<string, unknown>, currentValue = 0): BiGoal {
    const target = Number(row.target_value || 0);
    return {
      id: String(row.id),
      companyId: String(row.company_id),
      unitId: row.unit_id ? String(row.unit_id) : null,
      metric: String(row.metric),
      targetValue: target,
      periodStart: String(row.period_start),
      periodEnd: String(row.period_end),
      label: row.label ? String(row.label) : null,
      active: Boolean(row.active),
      currentValue,
      progressPct: progressPct(currentValue, target),
      createdAt: String(row.created_at),
    };
  }

export function mapAlert(row: Record<string, unknown>): BiAlert {
    return {
      id: String(row.id),
      companyId: String(row.company_id),
      code: String(row.code),
      severity: String(row.severity),
      title: String(row.title),
      message: String(row.message),
      recommendation: row.recommendation ? String(row.recommendation) : null,
      evidence: (row.evidence as Record<string, unknown>) || {},
      readAt: row.read_at ? String(row.read_at) : null,
      createdAt: String(row.created_at),
    };
  }

export function mapConnector(row: Record<string, unknown>): BiConnector {
    return {
      id: String(row.id),
      companyId: String(row.company_id),
      provider: String(row.provider),
      status: String(row.status),
      config: (row.config as Record<string, unknown>) || {},
      lastSyncAt: row.last_sync_at ? String(row.last_sync_at) : null,
    };
  }
