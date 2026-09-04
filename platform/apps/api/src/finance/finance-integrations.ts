import type { AuthContext } from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import { ContractSignedEvent } from '../sales/events/sales.events';
import { SUBSCRIPTION_CREATED, SUBSCRIPTION_RENEWED } from './events/finance.events';
import { createPayable } from './finance-payables';
import { createReceivable, receiveManual } from './finance-receivables';
import { DEV_UNIT, primaryCompany, type FinanceRuntime } from './finance.runtime';

export async function onContractSigned(rt: FinanceRuntime, payload: ContractSignedEvent) {
  if (!payload.studentId || !payload.planId) return null;
  const plan = await rt.repo.getPlan(payload.planId);
  if (!plan) return null;
  const amount = Number(plan.price);
  const enrollmentFee = Number(plan.enrollment_fee || 0);
  const nextDue = new Date();
  nextDue.setDate(nextDue.getDate() + Number(plan.duration_days || 30));
  const sub = await rt.repo.insertSubscription({
    company_id: payload.companyId,
    student_id: payload.studentId,
    plan_id: payload.planId,
    enrollment_id: payload.enrollmentId,
    contract_id: payload.contractId,
    gateway: 'stub',
    recurrence: 'monthly',
    next_due_date: nextDue.toISOString().slice(0, 10),
    amount,
    status: 'active',
  });
  const due = new Date().toISOString().slice(0, 10);
  const rec = await rt.repo.insertReceivable({
    company_id: payload.companyId,
    student_id: payload.studentId,
    enrollment_id: payload.enrollmentId,
    plan_id: payload.planId,
    contract_id: payload.contractId,
    subscription_id: sub.id,
    description: `Mensalidade ${String(plan.name)}`,
    amount,
    due_date: due,
    competence_month: `${due.slice(0, 8)}01`,
    status: 'open',
  });
  let feeRec = null;
  if (enrollmentFee > 0) {
    feeRec = await rt.repo.insertReceivable({
      company_id: payload.companyId,
      student_id: payload.studentId,
      enrollment_id: payload.enrollmentId,
      plan_id: payload.planId,
      contract_id: payload.contractId,
      subscription_id: sub.id,
      description: `Taxa de matrícula ${String(plan.name)}`,
      amount: enrollmentFee,
      due_date: due,
      competence_month: `${due.slice(0, 8)}01`,
      status: 'open',
    });
  }
  await rt.repo.insertOutbox({
    company_id: payload.companyId,
    aggregate_type: 'subscription',
    aggregate_id: sub.id,
    event_type: SUBSCRIPTION_CREATED,
    payload: {
      ...payload,
      subscriptionId: sub.id,
      receivableId: rec.id,
      enrollmentFeeReceivableId: feeRec?.id || null,
    },
    status: 'pending',
  });
  rt.events.emit(SUBSCRIPTION_CREATED, {
    companyId: payload.companyId,
    subscriptionId: sub.id,
    studentId: payload.studentId,
    planId: payload.planId,
    contractId: payload.contractId,
  });
  return { subscription: sub, receivable: rec, enrollmentFeeReceivable: feeRec };
}

export async function createReceivableForEnrollmentRenewal(
  rt: FinanceRuntime,
  input: {
    companyId: string;
    unitId?: string | null;
    studentId: string;
    enrollmentId: string;
    planId: string;
    planName: string;
    amount: number;
    dueDate: string;
    createdBy?: string;
    description?: string;
  },
) {
  const rec = await rt.repo.insertReceivable({
    company_id: input.companyId,
    unit_id: input.unitId || DEV_UNIT,
    student_id: input.studentId,
    enrollment_id: input.enrollmentId,
    plan_id: input.planId,
    description: input.description || `Renovação — ${input.planName}`,
    amount: input.amount,
    due_date: input.dueDate.slice(0, 10),
    competence_month: `${input.dueDate.slice(0, 8)}01`,
    status: 'open',
    created_by: input.createdBy || null,
  });
  const existing = await rt.repo.findActiveSubscription(input.companyId, input.studentId);
  if (existing && !input.description) {
    const next = new Date(input.dueDate);
    next.setMonth(next.getMonth() + 1);
    await rt.repo.updateSubscription(existing.id, {
      next_due_date: next.toISOString().slice(0, 10),
      amount: input.amount,
      enrollment_id: input.enrollmentId,
      plan_id: input.planId,
    });
  }
  return rec;
}

export async function renewDueSubscriptions(
  rt: FinanceRuntime,
  asOf = new Date().toISOString().slice(0, 10),
) {
  const due = await rt.repo.dueSubscriptions(asOf);
  const created = [];
  for (const sub of due) {
    const plan = await rt.repo.getPlan(sub.planId);
    const rec = await rt.repo.insertReceivable({
      company_id: sub.companyId,
      unit_id: sub.unitId,
      student_id: sub.studentId,
      enrollment_id: sub.enrollmentId,
      plan_id: sub.planId,
      contract_id: sub.contractId,
      subscription_id: sub.id,
      description: `Renovação ${plan ? String(plan.name) : 'assinatura'}`,
      amount: sub.amount,
      due_date: asOf,
      status: 'open',
    });
    const next = new Date(asOf);
    if (sub.recurrence === 'yearly') next.setFullYear(next.getFullYear() + 1);
    else if (sub.recurrence === 'weekly') next.setDate(next.getDate() + 7);
    else if (sub.recurrence === 'quarterly') next.setMonth(next.getMonth() + 3);
    else next.setMonth(next.getMonth() + 1);
    await rt.repo.updateSubscription(sub.id, {
      next_due_date: next.toISOString().slice(0, 10),
    });
    await rt.repo.insertOutbox({
      company_id: sub.companyId,
      aggregate_type: 'subscription',
      aggregate_id: sub.id,
      event_type: SUBSCRIPTION_RENEWED,
      payload: { subscriptionId: sub.id, receivableId: rec.id },
      status: 'pending',
    });
    rt.events.emit(SUBSCRIPTION_RENEWED, { subscriptionId: sub.id, receivableId: rec.id });
    created.push(rec);
  }
  return created;
}

export async function resolveLojaCostCenterId(
  rt: FinanceRuntime,
  companyId: string,
): Promise<string | null> {
  const centers = await rt.repo.listCostCenters([companyId]);
  const loja = centers.find((c) => /loja/i.test(c.name));
  return loja?.id || centers[0]?.id || null;
}

export async function registerPosSalePayment(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  input: {
    studentId?: string | null;
    description: string;
    amount: number;
    discount?: number;
    unitId?: string | null;
    paymentMethod: 'pix' | 'card' | 'cash' | 'internal_credit' | 'voucher';
    notes?: string;
  },
) {
  const companyId = primaryCompany(auth, auth.companyId);
  const costCenterId = await resolveLojaCostCenterId(rt, companyId);
  const today = new Date().toISOString().slice(0, 10);
  const rec = await createReceivable(rt, user, auth, {
    description: input.description,
    amount: input.amount,
    discount: input.discount || 0,
    dueDate: today,
    studentId: input.studentId || undefined,
    unitId: input.unitId || auth.defaultUnitId || DEV_UNIT,
    costCenterId: costCenterId || undefined,
    notes: input.notes || `PDV:${input.paymentMethod}`,
  });

  if (input.paymentMethod === 'internal_credit') {
    return { receivable: rec, paid: false };
  }

  const paid = await receiveManual(rt, user, auth, rec.id, {});
  return { receivable: paid, paid: true };
}

export async function createPayableForPurchase(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  input: {
    supplierId: string;
    description: string;
    amount: number;
    unitId?: string | null;
    dueDate?: string;
    notes?: string;
  },
) {
  const costCenterId = await resolveLojaCostCenterId(
    rt,
    primaryCompany(auth, auth.companyId),
  );
  const due =
    input.dueDate ||
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  return createPayable(rt, user, auth, {
    description: input.description,
    amount: input.amount,
    dueDate: due,
    supplierId: input.supplierId,
    unitId: input.unitId || auth.defaultUnitId || DEV_UNIT,
    costCenterId: costCenterId || undefined,
    category: 'estoque',
    notes: input.notes,
  });
}
