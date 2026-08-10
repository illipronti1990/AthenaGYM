/**
 * Zera dados operacionais/demo do tenant Athena para testes com usuários reais.
 * PRESERVA: company, units, roles/permissions, profiles, memberships, user_roles,
 *           catálogos estruturais (modalidades, salas, stages, categorias…).
 *
 * Uso:
 *   cd platform/apps/api
 *   ENV_FILE=.env.production.local node scripts/cleanup-demo-operational-data.mjs
 *   DRY_RUN=1 ENV_FILE=.env.production.local node scripts/cleanup-demo-operational-data.mjs
 */
import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const envFile = process.env.ENV_FILE || '.env.production.local';
const envCandidates = [
  resolve(__dirname, `../${envFile}`),
  resolve(__dirname, '../.env'),
];
const envPath = envCandidates.find((p) => existsSync(p));
if (!envPath) {
  console.error('Env não encontrado');
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

const url = env.SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const COMPANY_ID = '11111111-1111-1111-1111-111111111111';
const DRY_RUN = process.env.DRY_RUN === '1';

/** Tabelas operacionais a limpar (ordem: filhos → pais quando possível). */
const WIPE_TABLES = [
  // AI / analytics snapshots
  'ai_workout_suggestions',
  'predictions',
  'kpi_snapshots',
  'occupancy_snapshots',
  'export_jobs',
  'outbox_events',
  'webhook_deliveries',
  'partner_api_logs',
  'api_usage_logs',
  'schedule_audit_logs',
  'workout_change_logs',
  'backup_logs',
  'security_events',
  'audit_logs',
  'user_sessions',
  'login_events',

  // Engagement / CRM activity
  'loyalty_redemptions',
  'loyalty_ledger',
  'loyalty_accounts',
  'referrals',
  'nps_responses',
  'messages',
  'conversations',
  'notifications',
  'automation_runs',
  'campaigns',
  'leads',
  'achievements',
  'challenges',

  // Access / agenda
  'class_enrollments',
  'checkins',
  'access_logs',
  'schedules',

  // Workouts
  'workout_sessions',
  'progress_photos',
  'assessments',
  'workouts',
  'workout_templates',

  // Sales / enrollments / contracts
  'enrollment_events',
  'enrollment_freezes',
  'enrollment_plan_changes',
  'enrollments',
  'subscriptions',
  'contracts',
  'invoices',
  'payment_transactions',
  'pos_sales',

  // Finance movements (keep chart accounts) — FKs: receipts→payables→suppliers; receivables→cash_sessions
  'bank_statement_lines',
  'bank_statements',
  'cash_session_movements',
  'cash_movements',
  'receivables',
  'cash_sessions',
  'purchase_receipts',
  'payables',

  // Inventory movements (keep catalog categories)
  'purchase_orders',
  'stock_movements',
  'inventory_counts',
  'products',
  'suppliers',

  // Forms / docs / HR ops
  'form_signatures',
  'form_uploads',
  'form_drafts',
  'company_documents',
  'maintenance_history',
  'maintenance_orders',
  'assets',
  'internal_incidents',
  'employees',
  'invites',
  'lgpd_requests',
  'consents',
  'partner_access_requests',
  'commercial_onboarding',
  'dashboard_layouts',
  'saved_filters',
  'table_preferences',
  'user_favorites',
  'form_templates',

  // Students last (after FKs)
  'students',

  // Demo plans/subscriptions leftovers already wiped; plans seeded — wipe seed plans too
  'plans',
];

/** Nunca apagar. */
const NEVER = new Set([
  'companies',
  'units',
  'roles',
  'permissions',
  'role_permissions',
  'profiles',
  'memberships',
  'user_roles',
  'gym_settings',
  'administrative_settings',
  'tenant_features',
  'tenant_limits',
  'tenant_domains',
  'modalities',
  'rooms',
  'pipeline_stages',
  'departments',
  'cost_centers',
  'asset_categories',
  'document_categories',
  'product_categories',
  'hr_job_titles',
  'loyalty_earn_rules',
  'loyalty_rewards',
  'message_templates',
  'financial_accounts',
  'payment_methods',
  'access_rules',
  'access_devices',
  'exercises',
  'partners',
  'partner_integrations',
  'audience_segments',
  'referral_program_settings',
  'nps_surveys',
  'communication_preferences',
  'automation_flows',
]);

const admin = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function countCompany(table) {
  const { count, error } = await admin
    .from(table)
    .select('*', { count: 'exact', head: true })
    .eq('company_id', COMPANY_ID);
  if (error) return { count: null, error: error.message };
  return { count: count || 0 };
}

async function wipeCompany(table) {
  if (NEVER.has(table)) {
    console.log(`SKIP (preserve) ${table}`);
    return { skipped: true };
  }
  const before = await countCompany(table);
  if (before.error) {
    console.log(`SKIP (missing) ${table}: ${before.error.slice(0, 60)}`);
    return { skipped: true };
  }
  if (before.count === 0) {
    console.log(`OK empty ${table}`);
    return { deleted: 0 };
  }
  if (DRY_RUN) {
    console.log(`DRY would delete ${before.count} from ${table}`);
    return { deleted: before.count, dry: true };
  }

  // Delete in pages if needed — PostgREST delete by company_id
  const { error, count } = await admin
    .from(table)
    .delete({ count: 'exact' })
    .eq('company_id', COMPANY_ID);
  if (error) {
    console.log(`FAIL ${table}: ${error.message}`);
    return { error: error.message };
  }
  console.log(`WIPED ${table}: ${count ?? before.count}`);
  return { deleted: count ?? before.count };
}

async function main() {
  console.log('Env:', envPath);
  console.log('Company:', COMPANY_ID);
  console.log(DRY_RUN ? 'MODE: DRY_RUN' : 'MODE: LIVE WIPE');
  console.log('');

  let total = 0;
  const failures = [];
  for (const table of WIPE_TABLES) {
    const r = await wipeCompany(table);
    if (r.error) failures.push({ table, error: r.error });
    if (r.deleted) total += r.deleted;
  }

  console.log('\n=== Resumo ===');
  console.log('Linhas afetadas:', total);
  if (failures.length) {
    console.log('Falhas (FK?):');
    for (const f of failures) console.log(' -', f.table, f.error);
    process.exitCode = 1;
  } else {
    console.log('Preservados: profiles, roles, company/units, catálogos.');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
