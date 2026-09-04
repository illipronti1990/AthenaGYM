import { ForbiddenException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthContext } from '@movvo/shared';
import { AuditService } from '../audit/audit.service';
import { FinanceRepository } from './finance.repository';

export const DEV_COMPANY = '11111111-1111-1111-1111-111111111111';
export const DEV_UNIT = '22222222-2222-2222-2222-222222222222';

export type FinanceRuntime = {
  repo: FinanceRepository;
  events: EventEmitter2;
  audit: AuditService;
};

export function companyIds(auth: AuthContext, companyId?: string | null): string[] {
  if (auth.isSuperAdmin) {
    return companyId ? [companyId] : auth.companyIds.length ? auth.companyIds : [DEV_COMPANY];
  }
  if (!auth.companyIds.length) throw new ForbiddenException('No company access');
  if (companyId && !auth.companyIds.includes(companyId)) {
    throw new ForbiddenException('Company not allowed');
  }
  return companyId ? [companyId] : auth.companyIds;
}

export function primaryCompany(auth: AuthContext, companyId?: string | null): string {
  return companyIds(auth, companyId)[0];
}
