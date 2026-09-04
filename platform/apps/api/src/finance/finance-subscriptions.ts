import { BadRequestException } from '@nestjs/common';
import type { AuthContext } from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import { CreateSubscriptionDto } from './dto/finance.dto';
import { SUBSCRIPTION_CREATED } from './events/finance.events';
import {
  DEV_UNIT,
  companyIds,
  primaryCompany,
  type FinanceRuntime,
} from './finance.runtime';

export async function ensureSubscriptionFromPlanName(
  rt: FinanceRuntime,
  params: {
    companyId: string;
    studentId: string;
    unitId?: string | null;
    planName?: string | null;
  },
) {
  const planName = params.planName?.trim();
  if (!planName) return null;

  const existing = await rt.repo.findActiveSubscription(params.companyId, params.studentId);
  if (existing) return existing;

  const plan = await rt.repo.findPlanByName(params.companyId, planName);
  if (!plan) return null;

  const amount = Number(plan.price ?? 0);
  const durationDays = Number(plan.duration_days ?? 30);
  const recurrence =
    durationDays >= 360 ? 'yearly' : durationDays >= 80 ? 'quarterly' : 'monthly';
  const nextDue = new Date();
  if (recurrence === 'yearly') nextDue.setFullYear(nextDue.getFullYear() + 1);
  else if (recurrence === 'quarterly') nextDue.setMonth(nextDue.getMonth() + 3);
  else nextDue.setMonth(nextDue.getMonth() + 1);

  const sub = await rt.repo.insertSubscription({
    company_id: params.companyId,
    unit_id: params.unitId || DEV_UNIT,
    student_id: params.studentId,
    plan_id: String(plan.id),
    gateway: 'stub',
    recurrence,
    next_due_date: nextDue.toISOString().slice(0, 10),
    amount,
    status: 'active',
  });

  rt.events.emit(SUBSCRIPTION_CREATED, {
    companyId: params.companyId,
    subscriptionId: sub.id,
    studentId: params.studentId,
    planId: String(plan.id),
    contractId: null,
  });
  return sub;
}

export async function syncSubscriptionsFromStudentPlans(rt: FinanceRuntime, auth: AuthContext) {
  const ids = companyIds(auth);
  const students = await rt.repo.listStudentsWithPlan(ids);
  let created = 0;
  for (const s of students) {
    const sub = await ensureSubscriptionFromPlanName(rt, {
      companyId: s.company_id,
      studentId: s.id,
      unitId: s.unit_id,
      planName: s.plan_name,
    });
    if (sub) created += 1;
  }
  return { scanned: students.length, ensured: created };
}

export async function listSubscriptions(rt: FinanceRuntime, auth: AuthContext, studentId?: string) {
  await syncSubscriptionsFromStudentPlans(rt, auth);
  return rt.repo.listSubscriptions(companyIds(auth), studentId);
}

export async function createSubscription(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  dto: CreateSubscriptionDto,
) {
  const companyId = primaryCompany(auth, dto.companyId || auth.companyId);
  const plan = await rt.repo.getPlan(dto.planId);
  if (!plan) throw new BadRequestException('Invalid plan');
  const amount = dto.amount ?? Number(plan.price);
  const nextDue = dto.nextDueDate || new Date().toISOString().slice(0, 10);
  const sub = await rt.repo.insertSubscription({
    company_id: companyId,
    unit_id: dto.unitId || auth.defaultUnitId || DEV_UNIT,
    student_id: dto.studentId,
    plan_id: dto.planId,
    enrollment_id: dto.enrollmentId || null,
    contract_id: dto.contractId || null,
    gateway: dto.gateway || 'stub',
    recurrence: dto.recurrence || 'monthly',
    next_due_date: nextDue.slice(0, 10),
    amount,
    status: 'active',
  });
  await rt.repo.insertOutbox({
    company_id: companyId,
    aggregate_type: 'subscription',
    aggregate_id: sub.id,
    event_type: SUBSCRIPTION_CREATED,
    payload: { subscriptionId: sub.id, studentId: dto.studentId, planId: dto.planId },
    status: 'pending',
  });
  rt.events.emit(SUBSCRIPTION_CREATED, {
    companyId,
    subscriptionId: sub.id,
    studentId: dto.studentId,
    planId: dto.planId,
    contractId: dto.contractId || null,
  });
  await rt.audit.log({
    companyId,
    userId: user.id,
    module: 'finance',
    action: 'create_subscription',
    entity: 'subscription',
    entityId: sub.id,
  });
  return sub;
}
