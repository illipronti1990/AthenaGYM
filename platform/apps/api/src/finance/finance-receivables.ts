import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  calcReceivableNet,
  resolveReceivableDisplayStatus,
  splitInstallments,
  type AuthContext,
} from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import {
  CreateReceivableDto,
  InstallmentsDto,
  ReceivePaymentDto,
  RenegotiateDto,
  UpdateReceivableDto,
} from './dto/finance.dto';
import { emitPaymentConfirmed } from './finance-payments';
import {
  DEV_UNIT,
  companyIds,
  primaryCompany,
  type FinanceRuntime,
} from './finance.runtime';

export function listReceivables(
  rt: FinanceRuntime,
  auth: AuthContext,
  filters?: {
    studentId?: string;
    planId?: string;
    paymentMethodId?: string;
    trainerId?: string;
    unitId?: string;
    status?: string;
    from?: string;
    to?: string;
  },
) {
  const ids = companyIds(auth);
  void rt.repo.markOverdueReceivables(ids, new Date().toISOString().slice(0, 10));
  return rt.repo.listReceivables(ids, filters);
}

export async function createReceivable(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  dto: CreateReceivableDto,
) {
  const companyId = primaryCompany(auth, dto.companyId || auth.companyId);
  const due = dto.dueDate.slice(0, 10);
  const rec = await rt.repo.insertReceivable({
    company_id: companyId,
    unit_id: dto.unitId || auth.defaultUnitId || DEV_UNIT,
    student_id: dto.studentId || null,
    enrollment_id: dto.enrollmentId || null,
    plan_id: dto.planId || null,
    trainer_id: dto.trainerId || null,
    contract_id: dto.contractId || null,
    subscription_id: dto.subscriptionId || null,
    cost_center_id: dto.costCenterId || null,
    description: dto.description,
    amount: dto.amount,
    discount: dto.discount || 0,
    addition: dto.addition || 0,
    interest: dto.interest || 0,
    fine: dto.fine || 0,
    due_date: due,
    competence_month: `${due.slice(0, 8)}01`,
    notes: dto.notes || null,
    status: 'open',
    created_by: user.id,
  });
  await rt.audit.log({
    companyId,
    userId: user.id,
    module: 'finance',
    action: 'create_receivable',
    entity: 'receivable',
    entityId: rec.id,
  });
  return {
    ...rec,
    displayStatus: resolveReceivableDisplayStatus(rec.status, rec.dueDate),
  };
}

export async function updateReceivable(
  rt: FinanceRuntime,
  auth: AuthContext,
  id: string,
  dto: UpdateReceivableDto,
) {
  const existing = await rt.repo.getReceivable(id);
  if (!existing) throw new NotFoundException('Receivable not found');
  companyIds(auth, existing.companyId);
  return rt.repo.updateReceivable(id, {
    description: dto.description ?? existing.description,
    amount: dto.amount ?? existing.amount,
    due_date: dto.dueDate ?? existing.dueDate,
    discount: dto.discount ?? existing.discount,
    addition: dto.addition ?? existing.addition,
    interest: dto.interest ?? existing.interest,
    fine: dto.fine ?? existing.fine,
    status: dto.status ?? existing.status,
    notes: dto.notes ?? existing.notes,
    payment_method_id: dto.paymentMethodId ?? existing.paymentMethodId,
  });
}

export async function receiveManual(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
  dto: ReceivePaymentDto = {},
) {
  const rec = await rt.repo.getReceivable(id);
  if (!rec) throw new NotFoundException('Receivable not found');
  companyIds(auth, rec.companyId);
  if (rec.status === 'paid' || rec.status === 'cancelled' || rec.status === 'refunded') {
    throw new BadRequestException('Receivable cannot be paid');
  }

  const interest = dto.interest ?? rec.interest;
  const fine = dto.fine ?? rec.fine;
  const net = calcReceivableNet({
    amount: rec.amount,
    discount: rec.discount,
    addition: rec.addition,
    interest,
    fine,
  });
  const remaining = Math.max(0, Math.round((net - rec.amountPaid) * 100) / 100);
  if (remaining <= 0) throw new BadRequestException('Nothing left to receive');

  const payAmount =
    dto.amount != null ? Math.round(dto.amount * 100) / 100 : remaining;
  if (payAmount <= 0) throw new BadRequestException('Invalid payment amount');
  if (payAmount > remaining + 0.001) {
    throw new BadRequestException('Amount exceeds remaining balance');
  }

  const paidAt = new Date().toISOString();
  const newPaid = Math.round((rec.amountPaid + payAmount) * 100) / 100;
  const fullyPaid = newPaid >= net - 0.001;
  const unitId = rec.unitId || auth.defaultUnitId || DEV_UNIT;
  const session = await rt.repo.getOpenCashSession(rec.companyId, unitId);

  const updated = await rt.repo.updateReceivable(id, {
    interest,
    fine,
    amount_paid: newPaid,
    status: fullyPaid ? 'paid' : 'partial',
    paid_at: fullyPaid ? paidAt : rec.paidAt,
    payment_method_id: dto.paymentMethodId || rec.paymentMethodId,
    cashier_user_id: user.id,
    cash_session_id: session?.id || rec.cashSessionId,
    notes: dto.notes ?? rec.notes,
  });

  await rt.repo.insertCashMovement({
    company_id: rec.companyId,
    unit_id: rec.unitId,
    cost_center_id: rec.costCenterId,
    movement_date: paidAt.slice(0, 10),
    direction: 'in',
    amount: payAmount,
    description: `Recebimento ${rec.description}`,
    source_type: 'receivable',
    source_id: id,
  });

  if (session) {
    await rt.repo.insertCashSessionMovement({
      session_id: session.id,
      company_id: rec.companyId,
      movement_type: 'sale',
      amount: payAmount,
      payment_method_id: dto.paymentMethodId || null,
      receivable_id: id,
      notes: dto.notes || null,
      created_by: user.id,
    });
    await rt.repo.updateCashSession(session.id, {
      expected_amount: Math.round((session.expectedAmount + payAmount) * 100) / 100,
    });
  }

  const idempotencyKey = `manual:${id}:${paidAt}:${payAmount}`;
  await rt.repo.insertTransaction({
    company_id: rec.companyId,
    receivable_id: id,
    subscription_id: rec.subscriptionId,
    payment_method_id: dto.paymentMethodId || null,
    cash_session_id: session?.id || null,
    gateway: 'stub',
    external_id: null,
    idempotency_key: idempotencyKey,
    status: 'paid',
    amount: payAmount,
    paid_at: paidAt,
    nsu: dto.nsu || null,
    authorization_code: dto.authorizationCode || null,
    card_brand: dto.cardBrand || null,
    installments: dto.installments || 1,
  });

  if (fullyPaid) {
    await emitPaymentConfirmed(rt, {
      companyId: rec.companyId,
      receivableId: id,
      transactionId: id,
      studentId: rec.studentId,
      subscriptionId: rec.subscriptionId,
      amount: payAmount,
      paidAt,
    });
  }
  await rt.audit.log({
    companyId: rec.companyId,
    userId: user.id,
    module: 'finance',
    action: 'receive',
    entity: 'receivable',
    entityId: id,
    metadata: { payAmount, fullyPaid },
  });
  return {
    ...updated,
    displayStatus: resolveReceivableDisplayStatus(updated.status, updated.dueDate),
  };
}

export async function cancelReceivable(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
) {
  const rec = await rt.repo.getReceivable(id);
  if (!rec) throw new NotFoundException('Receivable not found');
  companyIds(auth, rec.companyId);
  const updated = await rt.repo.updateReceivable(id, { status: 'cancelled' });
  await rt.audit.log({
    companyId: rec.companyId,
    userId: user.id,
    module: 'finance',
    action: 'cancel_receivable',
    entity: 'receivable',
    entityId: id,
  });
  return updated;
}

export async function refundReceivable(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
) {
  const rec = await rt.repo.getReceivable(id);
  if (!rec) throw new NotFoundException('Receivable not found');
  companyIds(auth, rec.companyId);
  if (rec.status !== 'paid') throw new BadRequestException('Only paid can be refunded');
  const amount = calcReceivableNet(rec);
  const updated = await rt.repo.updateReceivable(id, { status: 'refunded' });
  await rt.repo.insertCashMovement({
    company_id: rec.companyId,
    unit_id: rec.unitId,
    cost_center_id: rec.costCenterId,
    movement_date: new Date().toISOString().slice(0, 10),
    direction: 'out',
    amount,
    description: `Estorno ${rec.description}`,
    source_type: 'refund',
    source_id: id,
  });
  await rt.audit.log({
    companyId: rec.companyId,
    userId: user.id,
    module: 'finance',
    action: 'refund',
    entity: 'receivable',
    entityId: id,
  });
  return updated;
}

export async function renegotiate(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
  dto: RenegotiateDto,
) {
  const rec = await rt.repo.getReceivable(id);
  if (!rec) throw new NotFoundException('Receivable not found');
  companyIds(auth, rec.companyId);
  await rt.repo.updateReceivable(id, { status: 'cancelled' });
  return rt.repo.insertReceivable({
    company_id: rec.companyId,
    unit_id: rec.unitId,
    student_id: rec.studentId,
    contract_id: rec.contractId,
    subscription_id: rec.subscriptionId,
    cost_center_id: rec.costCenterId,
    description: `Renegociação: ${rec.description}`,
    amount: dto.newAmount,
    due_date: dto.newDueDate.slice(0, 10),
    status: 'open',
    created_by: user.id,
  });
}

export async function installments(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
  dto: InstallmentsDto,
) {
  const rec = await rt.repo.getReceivable(id);
  if (!rec) throw new NotFoundException('Receivable not found');
  companyIds(auth, rec.companyId);
  const parts = splitInstallments(calcReceivableNet(rec), dto.count);
  await rt.repo.updateReceivable(id, { status: 'cancelled' });
  const created = [];
  const base = new Date(rec.dueDate);
  for (let i = 0; i < parts.length; i++) {
    const due = new Date(base);
    due.setMonth(due.getMonth() + i);
    created.push(
      await rt.repo.insertReceivable({
        company_id: rec.companyId,
        unit_id: rec.unitId,
        student_id: rec.studentId,
        contract_id: rec.contractId,
        subscription_id: rec.subscriptionId,
        cost_center_id: rec.costCenterId,
        description: `${rec.description} (${i + 1}/${parts.length})`,
        amount: parts[i],
        due_date: due.toISOString().slice(0, 10),
        status: 'open',
        created_by: user.id,
      }),
    );
  }
  return created;
}
