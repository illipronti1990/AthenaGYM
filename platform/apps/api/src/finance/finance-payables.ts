import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { AuthContext } from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import { CreatePayableDto, UpdatePayableDto } from './dto/finance.dto';
import {
  DEV_UNIT,
  companyIds,
  primaryCompany,
  type FinanceRuntime,
} from './finance.runtime';

export function listPayables(rt: FinanceRuntime, auth: AuthContext) {
  return rt.repo.listPayables(companyIds(auth));
}

export async function createPayable(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  dto: CreatePayableDto,
) {
  const companyId = primaryCompany(auth, dto.companyId || auth.companyId);
  let supplierId = dto.supplierId || null;
  if (!supplierId && dto.supplierName) {
    const s = await rt.repo.insertSupplier({
      company_id: companyId,
      name: dto.supplierName,
      active: true,
    });
    supplierId = s.id;
  }
  const due = dto.dueDate.slice(0, 10);
  return rt.repo.insertPayable({
    company_id: companyId,
    unit_id: dto.unitId || auth.defaultUnitId || DEV_UNIT,
    supplier_id: supplierId,
    cost_center_id: dto.costCenterId || null,
    description: dto.description,
    amount: dto.amount,
    due_date: due,
    category: dto.category || 'outros',
    competence_month: dto.competenceMonth
      ? dto.competenceMonth.slice(0, 10)
      : `${due.slice(0, 8)}01`,
    installment_label: dto.installmentLabel || null,
    notes: dto.notes || null,
    attachment_url: dto.attachmentUrl || null,
    status: 'open',
    created_by: user.id,
  });
}

export async function updatePayable(
  rt: FinanceRuntime,
  auth: AuthContext,
  id: string,
  dto: UpdatePayableDto,
) {
  const pay = await rt.repo.getPayable(id);
  if (!pay) throw new NotFoundException('Payable not found');
  companyIds(auth, pay.companyId);
  if (pay.status === 'paid') throw new BadRequestException('Cannot edit paid payable');
  return rt.repo.updatePayable(id, {
    description: dto.description ?? pay.description,
    amount: dto.amount ?? pay.amount,
    due_date: dto.dueDate ?? pay.dueDate,
    category: dto.category ?? pay.category,
    cost_center_id: dto.costCenterId ?? pay.costCenterId,
    competence_month: dto.competenceMonth ?? pay.competenceMonth,
    installment_label: dto.installmentLabel ?? pay.installmentLabel,
    notes: dto.notes ?? pay.notes,
    attachment_url: dto.attachmentUrl ?? pay.attachmentUrl,
  });
}

export async function cancelPayable(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
) {
  const pay = await rt.repo.getPayable(id);
  if (!pay) throw new NotFoundException('Payable not found');
  companyIds(auth, pay.companyId);
  if (pay.status === 'paid') throw new BadRequestException('Cannot cancel paid payable');
  return rt.repo.updatePayable(id, { status: 'cancelled' });
}

export async function payPayable(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
) {
  const pay = await rt.repo.getPayable(id);
  if (!pay) throw new NotFoundException('Payable not found');
  companyIds(auth, pay.companyId);
  if (pay.status !== 'open') throw new BadRequestException('Payable is not open');
  const paidAt = new Date().toISOString();
  const updated = await rt.repo.updatePayable(id, { status: 'paid', paid_at: paidAt });
  await rt.repo.insertCashMovement({
    company_id: pay.companyId,
    unit_id: pay.unitId,
    cost_center_id: pay.costCenterId,
    movement_date: paidAt.slice(0, 10),
    direction: 'out',
    amount: pay.amount,
    description: `Pagamento ${pay.description}`,
    source_type: 'payable',
    source_id: id,
  });
  await rt.audit.log({
    companyId: pay.companyId,
    userId: user.id,
    module: 'finance',
    action: 'pay_payable',
    entity: 'payable',
    entityId: id,
  });
  return updated;
}
