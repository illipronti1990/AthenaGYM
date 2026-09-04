import { BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthContext } from '@movvo/shared';
import { OperationsService } from '../operations/operations.service';
import { StudentsService } from '../students/students.service';
import { AnalyticsRepository } from './analytics.repository';

export type AnalyticsRuntime = {
  repo: AnalyticsRepository;
  events: EventEmitter2;
  operations: OperationsService;
  students: StudentsService;
};

export type BiPersona = 'admin' | 'professor' | 'aluno';

export function requireCompanyId(auth: AuthContext): string {
  if (!auth.companyId) throw new BadRequestException('companyId required');
  return auth.companyId;
}

export function resolveBiPersona(auth: AuthContext): BiPersona {
  const roles = auth.roles || [];
  if (
    roles.includes('student') &&
    !roles.some((r) =>
      ['super_admin', 'admin', 'manager', 'finance', 'reception', 'trainer', 'personal'].includes(r),
    )
  ) {
    return 'aluno';
  }
  if (
    (roles.includes('trainer') || roles.includes('personal')) &&
    !roles.some((r) => ['super_admin', 'admin', 'manager', 'finance'].includes(r))
  ) {
    return 'professor';
  }
  return 'admin';
}
