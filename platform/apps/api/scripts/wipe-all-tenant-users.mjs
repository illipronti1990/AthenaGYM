/**
 * Zera TODOS os usuários (reais + demo) e dados restantes do tenant,
 * preservando apenas estrutura: company, units, RBAC system, catálogos.
 *
 *   ENV_FILE=.env.production.local node scripts/wipe-all-tenant-users.mjs
 */
import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const envFile = process.env.ENV_FILE || '.env.production.local';
const envPath = [
  resolve(__dirname, `../${envFile}`),
  resolve(__dirname, '../.env'),
].find((p) => existsSync(p));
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

const COMPANY_ID = '11111111-1111-1111-1111-111111111111';
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const LEFTOVER_OPS = [
  'ai_workout_suggestions',
  'predictions',
  'export_jobs',
  'outbox_events',
  'partner_api_logs',
  'schedule_audit_logs',
  'workout_change_logs',
  'audit_logs',
  'user_sessions',
  'notifications',
  'campaigns',
  'leads',
  'challenges',
  'class_enrollments',
  'checkins',
  'access_logs',
  'schedules',
  'progress_photos',
  'assessments',
  'workouts',
  'workout_templates',
  'enrollments',
  'subscriptions',
  'payment_transactions',
  'pos_sales',
  'cash_session_movements',
  'cash_movements',
  'receivables',
  'cash_sessions',
  'purchase_receipts',
  'payables',
  'purchase_orders',
  'stock_movements',
  'inventory_counts',
  'products',
  'suppliers',
  'invites',
  'lgpd_requests',
  'students',
  'plans',
  'user_mfa',
  'oauth_tokens',
  'api_clients',
  'marketplace_installations',
  'saas_support_tickets',
  'saas_payments',
  'saas_invoices',
  'saas_subscription_events',
  'saas_subscriptions',
  'saas_billing_customers',
  'internal_announcements',
];

async function wipeCompany(table) {
  const { count: before, error: cErr } = await admin
    .from(table)
    .select('*', { count: 'exact', head: true })
    .eq('company_id', COMPANY_ID);
  if (cErr) return;
  if (!before) return;
  const { error, count } = await admin
    .from(table)
    .delete({ count: 'exact' })
    .eq('company_id', COMPANY_ID);
  console.log(
    error ? `FAIL ${table}: ${error.message}` : `WIPED ${table}: ${count ?? before}`,
  );
}

async function main() {
  console.log('Env:', envPath);
  console.log('Wiping ALL users + leftover ops for company', COMPANY_ID);

  console.log('\n--- leftover ops ---');
  for (const t of LEFTOVER_OPS) await wipeCompany(t);

  const { data: profiles } = await admin
    .from('profiles')
    .select('id,email')
    .eq('company_id', COMPANY_ID);
  const profileIds = (profiles || []).map((p) => p.id);
  console.log(`\n--- profiles (${profileIds.length}) ---`);

  // user_roles / memberships first
  if (profileIds.length) {
    const { error: urErr, count: urCount } = await admin
      .from('user_roles')
      .delete({ count: 'exact' })
      .in('profile_id', profileIds);
    console.log(urErr ? `FAIL user_roles: ${urErr.message}` : `WIPED user_roles: ${urCount}`);

    const { error: mErr, count: mCount } = await admin
      .from('memberships')
      .delete({ count: 'exact' })
      .in('profile_id', profileIds);
    console.log(mErr ? `FAIL memberships: ${mErr.message}` : `WIPED memberships: ${mCount}`);

    // company-scoped custom roles owned by users? skip system roles
  }

  // Also wipe by company_id
  await wipeCompany('user_roles');
  await wipeCompany('memberships');

  const { error: pErr, count: pCount } = await admin
    .from('profiles')
    .delete({ count: 'exact' })
    .eq('company_id', COMPANY_ID);
  console.log(pErr ? `FAIL profiles: ${pErr.message}` : `WIPED profiles: ${pCount}`);

  console.log('\n--- auth.users ---');
  let page = 1;
  let deletedAuth = 0;
  for (;;) {
    const listed = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (listed.error) throw listed.error;
    const users = listed.data?.users || [];
    if (!users.length) break;
    for (const u of users) {
      const { error } = await admin.auth.admin.deleteUser(u.id);
      if (error) console.log(`FAIL auth ${u.email}: ${error.message}`);
      else {
        console.log(`DELETED auth ${u.email}`);
        deletedAuth += 1;
      }
    }
    if (users.length < 200) break;
    page += 1;
  }

  // verify
  const { count: leftProfiles } = await admin
    .from('profiles')
    .select('*', { count: 'exact', head: true })
    .eq('company_id', COMPANY_ID);
  const leftAuth = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  console.log('\n=== VERIFY ===');
  console.log('profiles left:', leftProfiles);
  console.log('auth users left:', leftAuth.data?.users?.length ?? 0);
  console.log('auth deleted:', deletedAuth);
  console.log('Preserved: company, units, system roles/permissions, catalogs.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
