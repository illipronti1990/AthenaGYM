import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  buildCashflow,
  type AuthContext,
  type CashDirection,
  type CashflowSummary,
} from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import {
  CashSessionAmountDto,
  CloseCashSessionDto,
  OpenCashSessionDto,
} from './dto/finance.dto';
import {
  DEV_UNIT,
  companyIds,
  primaryCompany,
  type FinanceRuntime,
} from './finance.runtime';

export function resolveCashRange(
  range?: string,
  from?: string,
  to?: string,
): { start: string; end: string } {
  const today = new Date();
  const endDefault = today.toISOString().slice(0, 10);
  if (from && to) return { start: from.slice(0, 10), end: to.slice(0, 10) };
  const r = range || 'month';
  if (r === 'today') return { start: endDefault, end: endDefault };
  if (r === 'week') {
    const start = new Date(today);
    start.setDate(start.getDate() - 6);
    return { start: start.toISOString().slice(0, 10), end: endDefault };
  }
  if (r === 'year') {
    return {
      start: `${today.getFullYear()}-01-01`,
      end: endDefault,
    };
  }
  return {
    start: new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10),
    end: endDefault,
  };
}

export async function cashflowSummary(
  rt: FinanceRuntime,
  auth: AuthContext,
  range?: string,
  from?: string,
  to?: string,
): Promise<CashflowSummary> {
  const ids = companyIds(auth);
  const { start, end } = resolveCashRange(range, from, to);
  const openingBalance = await rt.repo.sumCashBefore(ids, start);
  const rows = await rt.repo.listCashMovements(ids, start, end);
  const points = buildCashflow(
    rows.map((r) => ({
      date: String(r.movement_date),
      direction: r.direction as CashDirection,
      amount: Number(r.amount),
    })),
    openingBalance,
  );
  let inflow = 0;
  let outflow = 0;
  for (const r of rows) {
    if (r.direction === 'in') inflow += Number(r.amount);
    else outflow += Number(r.amount);
  }
  return {
    from: start,
    to: end,
    openingBalance,
    inflow: Math.round(inflow * 100) / 100,
    outflow: Math.round(outflow * 100) / 100,
    closingBalance: Math.round((openingBalance + inflow - outflow) * 100) / 100,
    points,
  };
}

export async function cashflow(rt: FinanceRuntime, auth: AuthContext, from?: string, to?: string) {
  const summary = await cashflowSummary(rt, auth, undefined, from, to);
  return summary.points;
}

export async function openCashSession(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  dto: OpenCashSessionDto,
) {
  const companyId = primaryCompany(auth, auth.companyId);
  const unitId = dto.unitId || auth.defaultUnitId || DEV_UNIT;
  const existing = await rt.repo.getOpenCashSession(companyId, unitId);
  if (existing) throw new BadRequestException('Already have an open cash session');
  const opening = dto.openingAmount ?? 0;
  return rt.repo.insertCashSession({
    company_id: companyId,
    unit_id: unitId,
    operator_user_id: user.id,
    opening_amount: opening,
    expected_amount: opening,
    status: 'open',
    notes: dto.notes || null,
  });
}

export async function currentCashSession(rt: FinanceRuntime, auth: AuthContext, unitId?: string) {
  const companyId = primaryCompany(auth, auth.companyId);
  return rt.repo.getOpenCashSession(companyId, unitId || auth.defaultUnitId || DEV_UNIT);
}

export async function addSessionMovement(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
  type: 'sangria' | 'supply',
  dto: CashSessionAmountDto,
) {
  const session = await rt.repo.getCashSession(id);
  if (!session) throw new NotFoundException('Cash session not found');
  companyIds(auth, session.companyId);
  if (session.status !== 'open') throw new BadRequestException('Session is closed');
  const delta = type === 'sangria' ? -dto.amount : dto.amount;
  const movement = await rt.repo.insertCashSessionMovement({
    session_id: id,
    company_id: session.companyId,
    movement_type: type,
    amount: dto.amount,
    notes: dto.notes || null,
    created_by: user.id,
  });
  await rt.repo.insertCashMovement({
    company_id: session.companyId,
    unit_id: session.unitId,
    movement_date: new Date().toISOString().slice(0, 10),
    direction: type === 'sangria' ? 'out' : 'in',
    amount: dto.amount,
    description: type === 'sangria' ? 'Sangria de caixa' : 'Suprimento de caixa',
    source_type: 'cash_session',
    source_id: id,
  });
  const updated = await rt.repo.updateCashSession(id, {
    expected_amount: Math.round((session.expectedAmount + delta) * 100) / 100,
  });
  return { session: updated, movement };
}

export function sangriaCashSession(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
  dto: CashSessionAmountDto,
) {
  return addSessionMovement(rt, user, auth, id, 'sangria', dto);
}

export function supplyCashSession(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
  dto: CashSessionAmountDto,
) {
  return addSessionMovement(rt, user, auth, id, 'supply', dto);
}

export async function closeCashSession(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
  dto: CloseCashSessionDto,
) {
  const session = await rt.repo.getCashSession(id);
  if (!session) throw new NotFoundException('Cash session not found');
  companyIds(auth, session.companyId);
  if (session.status !== 'open') throw new BadRequestException('Session already closed');
  const difference = Math.round((dto.countedAmount - session.expectedAmount) * 100) / 100;
  return rt.repo.updateCashSession(id, {
    status: 'closed',
    closed_at: new Date().toISOString(),
    counted_amount: dto.countedAmount,
    difference,
    notes: dto.notes ?? session.notes,
  });
}

export async function cashSessionReport(rt: FinanceRuntime, auth: AuthContext, id: string) {
  const session = await rt.repo.getCashSession(id);
  if (!session) throw new NotFoundException('Cash session not found');
  companyIds(auth, session.companyId);
  const movements = await rt.repo.listCashSessionMovements(id);
  let salesTotal = 0;
  let sangriaTotal = 0;
  let supplyTotal = 0;
  for (const m of movements) {
    if (m.movementType === 'sale') salesTotal += m.amount;
    if (m.movementType === 'sangria') sangriaTotal += m.amount;
    if (m.movementType === 'supply') supplyTotal += m.amount;
  }
  return {
    session,
    movements,
    salesTotal: Math.round(salesTotal * 100) / 100,
    sangriaTotal: Math.round(sangriaTotal * 100) / 100,
    supplyTotal: Math.round(supplyTotal * 100) / 100,
  };
}

export async function deleteCashflowDay(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  date: string,
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new BadRequestException('Invalid date. Use YYYY-MM-DD');
  }
  const ids = companyIds(auth);
  const deleted = await rt.repo.deleteCashMovementsByDate(ids, date);
  if (!deleted) throw new NotFoundException('Nenhum lançamento nesse dia');
  await rt.audit.log({
    companyId: ids[0],
    userId: user.id,
    module: 'finance',
    action: 'delete_cashflow_day',
    entity: 'cash_movement',
    entityId: date,
    metadata: { deleted },
  });
  return { ok: true, deleted };
}
