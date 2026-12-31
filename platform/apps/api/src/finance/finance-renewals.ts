import { Logger } from '@nestjs/common';
import type { FinanceSubscription } from '@movvo/shared';
import { SUBSCRIPTION_RENEWED } from './events/finance.events';
import type { FinanceRuntime } from './finance.runtime';

const logger = new Logger('FinanceRenewals');
const DAY_MS = 86_400_000;
/** Plans at least this long are priced for their whole duration, not per month. */
const LONG_PLAN_DAYS = 80;

export interface RenewalResult {
  renewed: number;
  /** Not billable (cancelled, frozen...) or already taken by another run. */
  skipped: number;
  failed: number;
}

/** Adds months in UTC, clamping to the last day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

export function nextRenewalDate(
  sub: Pick<FinanceSubscription, 'recurrence' | 'contractId' | 'amount'>,
  plan: Record<string, unknown> | null,
  asOf: string,
): string {
  const duration = Number(plan?.duration_days || 0);
  // Contract subscriptions are stored as "monthly" even for yearly plans.
  const chargesWholePlan = Boolean(sub.contractId) || sub.amount === Number(plan?.price);
  if (duration >= LONG_PLAN_DAYS && chargesWholePlan) return addDays(asOf, duration);
  if (sub.recurrence === 'yearly') return addMonths(asOf, 12);
  if (sub.recurrence === 'quarterly') return addMonths(asOf, 3);
  if (sub.recurrence === 'weekly') return addDays(asOf, 7);
  return addMonths(asOf, 1);
}

async function renewOne(rt: FinanceRuntime, sub: FinanceSubscription, asOf: string) {
  const { studentStatus, enrollment } = await rt.repo.getRenewalContext(sub);
  if (!studentStatus || ['cancelled', 'archived'].includes(studentStatus)) return false;
  if (
    sub.enrollmentId &&
    (!enrollment || ['cancelled', 'frozen', 'pending'].includes(enrollment.status))
  ) {
    return false;
  }

  // A plan change only touches the enrollment, so it wins over the subscription.
  const planChanged = Boolean(enrollment && enrollment.planId !== sub.planId);
  const planId = planChanged && enrollment ? enrollment.planId : sub.planId;
  const plan = await rt.repo.getPlan(planId);
  const amount = planChanged
    ? Number(enrollment?.monthlyFee ?? plan?.price ?? sub.amount)
    : sub.amount;

  // Free plans would only pile up R$ 0 charges that end up overdue.
  if (amount <= 0) return false;

  // Claim the due date first: concurrent runs and retries must never bill twice.
  const claimed = await rt.repo.claimSubscriptionRenewal(sub, {
    next_due_date: nextRenewalDate({ ...sub, amount }, plan, asOf),
    plan_id: planId,
    amount,
  });
  if (!claimed) return false;

  let receivableId: string;
  try {
    const rec = await rt.repo.insertReceivable({
      company_id: sub.companyId,
      unit_id: sub.unitId,
      student_id: sub.studentId,
      enrollment_id: sub.enrollmentId,
      plan_id: planId,
      contract_id: sub.contractId,
      subscription_id: sub.id,
      description: `Renovação ${plan ? String(plan.name) : 'assinatura'}`,
      amount,
      due_date: asOf,
      competence_month: `${asOf.slice(0, 8)}01`,
      status: 'open',
    });
    receivableId = rec.id;
  } catch (e) {
    await rt.repo.updateSubscription(sub.id, {
      next_due_date: sub.nextDueDate,
      plan_id: sub.planId,
      amount: sub.amount,
    });
    throw e;
  }

  await rt.repo.insertOutbox({
    company_id: sub.companyId,
    aggregate_type: 'subscription',
    aggregate_id: sub.id,
    event_type: SUBSCRIPTION_RENEWED,
    payload: { subscriptionId: sub.id, receivableId },
    status: 'pending',
  });
  rt.events.emit(SUBSCRIPTION_RENEWED, { subscriptionId: sub.id, receivableId });
  return true;
}

/** Bills every due subscription once. `companyIds: null` means all companies (worker only). */
export async function renewDueSubscriptions(
  rt: FinanceRuntime,
  companyIds: string[] | null,
  asOf = new Date().toISOString().slice(0, 10),
): Promise<RenewalResult> {
  const result: RenewalResult = { renewed: 0, skipped: 0, failed: 0 };
  for (const sub of await rt.repo.dueSubscriptions(asOf, companyIds)) {
    try {
      if (await renewOne(rt, sub, asOf)) result.renewed += 1;
      else result.skipped += 1;
    } catch (e) {
      result.failed += 1;
      const reason = e instanceof Error ? e.message : JSON.stringify(e);
      logger.error(`Renewal failed for subscription ${sub.id}: ${reason}`);
    }
  }
  return result;
}
