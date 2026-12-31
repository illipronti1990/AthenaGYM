import { BadRequestException, NotFoundException } from '@nestjs/common';
import { parsePixKey, type AuthContext } from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import {
  CreateAccountDto,
  CreateCostCenterDto,
  UpdateAccountDto,
  UpdateCostCenterDto,
} from './dto/finance.dto';
import {
  DEV_UNIT,
  companyIds,
  primaryCompany,
  type FinanceRuntime,
} from './finance.runtime';

/** Rejects a mistyped key on save, before any student pays to it. */
function validPixKey(value?: string | null): string | null {
  if (!value?.trim()) return null;
  try {
    return parsePixKey(value).key;
  } catch (e) {
    throw new BadRequestException((e as Error).message);
  }
}

export function dashboard(rt: FinanceRuntime, auth: AuthContext) {
  return rt.repo.dashboardStats(companyIds(auth));
}

export function listAccounts(rt: FinanceRuntime, auth: AuthContext) {
  return rt.repo.listAccounts(companyIds(auth));
}

export async function createAccount(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  dto: CreateAccountDto,
) {
  const companyId = primaryCompany(auth, dto.companyId || auth.companyId);
  return rt.repo.insertAccount({
    company_id: companyId,
    unit_id: dto.unitId || auth.defaultUnitId || DEV_UNIT,
    bank_name: dto.bankName,
    agency: dto.agency || null,
    account: dto.account || null,
    pix_key: validPixKey(dto.pixKey),
    status: 'active',
  });
}

export async function updateAccount(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  id: string,
  dto: UpdateAccountDto,
) {
  const existing = await rt.repo.getAccount(id);
  if (!existing) throw new NotFoundException('Conta não encontrada');
  companyIds(auth, existing.companyId);
  const patch: Record<string, unknown> = {};
  if (dto.bankName !== undefined) patch.bank_name = dto.bankName;
  if (dto.agency !== undefined) patch.agency = dto.agency || null;
  if (dto.account !== undefined) patch.account = dto.account || null;
  if (dto.pixKey !== undefined) patch.pix_key = validPixKey(dto.pixKey);
  if (dto.status !== undefined) patch.status = dto.status;
  const updated = await rt.repo.updateAccount(id, patch);
  await rt.audit.log({
    companyId: existing.companyId,
    userId: user.id,
    module: 'finance',
    action: 'update_account',
    entity: 'financial_account',
    entityId: id,
  });
  return updated;
}

export function listCostCenters(rt: FinanceRuntime, auth: AuthContext) {
  return rt.repo.listCostCenters(companyIds(auth));
}

export async function createCostCenter(
  rt: FinanceRuntime,
  auth: AuthContext,
  dto: CreateCostCenterDto,
) {
  const companyId = primaryCompany(auth, dto.companyId || auth.companyId);
  return rt.repo.insertCostCenter({
    company_id: companyId,
    name: dto.name,
    description: dto.description || null,
    category: dto.category || null,
    active: true,
  });
}

export async function updateCostCenter(
  rt: FinanceRuntime,
  auth: AuthContext,
  id: string,
  dto: UpdateCostCenterDto,
) {
  const patch: Record<string, unknown> = {};
  if (dto.name !== undefined) patch.name = dto.name;
  if (dto.description !== undefined) patch.description = dto.description;
  if (dto.category !== undefined) patch.category = dto.category;
  if (dto.active !== undefined) patch.active = dto.active;
  return rt.repo.updateCostCenter(id, companyIds(auth), patch);
}

export function softDeleteCostCenter(rt: FinanceRuntime, auth: AuthContext, id: string) {
  return rt.repo.softDeleteCostCenter(id, companyIds(auth));
}

export function listMethods(rt: FinanceRuntime) {
  return rt.repo.listMethods();
}
