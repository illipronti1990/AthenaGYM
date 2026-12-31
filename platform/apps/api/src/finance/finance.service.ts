import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { AuthContext, CashflowSummary, DelinquencyReport, DueAlertItem } from '@movvo/shared';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth.types';
import { ContractSignedEvent } from '../sales/events/sales.events';
import {
  CashSessionAmountDto,
  CloseCashSessionDto,
  CreateAccountDto,
  CreateCostCenterDto,
  CreatePayableDto,
  CreatePixDto,
  CreateReceivableDto,
  CreateSubscriptionDto,
  InstallmentsDto,
  OpenCashSessionDto,
  ReceivePaymentDto,
  ReconciliationImportDto,
  RenegotiateDto,
  UpdateAccountDto,
  UpdateCostCenterDto,
  UpdatePayableDto,
  UpdateReceivableDto,
} from './dto/finance.dto';
import {
  createAccount,
  createCostCenter,
  dashboard,
  listAccounts,
  listCostCenters,
  listMethods,
  softDeleteCostCenter,
  updateAccount,
  updateCostCenter,
} from './finance-accounts';
import {
  cashSessionReport,
  cashflow,
  cashflowSummary,
  closeCashSession,
  currentCashSession,
  deleteCashflowDay,
  openCashSession,
  sangriaCashSession,
  supplyCashSession,
} from './finance-cash';
import {
  createPayableForPurchase,
  createReceivableForEnrollmentRenewal,
  onContractSigned,
  registerPosSalePayment,
  resolveLojaCostCenterId,
} from './finance-integrations';
import {
  cancelPayable,
  createPayable,
  listPayables,
  payPayable,
  updatePayable,
} from './finance-payables';
import {
  confirmByExternalId,
  createPix,
  handleWebhook,
} from './finance-payments';
import {
  cancelReceivable,
  createReceivable,
  installments,
  listReceivables,
  receiveManual,
  refundReceivable,
  renegotiate,
  updateReceivable,
} from './finance-receivables';
import {
  autoMatch,
  delinquency,
  dre,
  dueAlerts,
  importReconciliation,
} from './finance-reports';
import { FinanceRepository } from './finance.repository';
import { companyIds, type FinanceRuntime } from './finance.runtime';
import {
  createSubscription,
  ensureSubscriptionFromPlanName,
  listSubscriptions,
  syncSubscriptionsFromStudentPlans,
} from './finance-subscriptions';
import { renewDueSubscriptions } from './finance-renewals';

@Injectable()
export class FinanceService {
  private readonly rt: FinanceRuntime;

  constructor(repo: FinanceRepository, events: EventEmitter2, audit: AuditService) {
    this.rt = { repo, events, audit };
  }

  dashboard(auth: AuthContext) {
    return dashboard(this.rt, auth);
  }
  listAccounts(auth: AuthContext) {
    return listAccounts(this.rt, auth);
  }
  createAccount(user: AuthUser, auth: AuthContext, dto: CreateAccountDto) {
    return createAccount(this.rt, user, auth, dto);
  }
  updateAccount(user: AuthUser, auth: AuthContext, id: string, dto: UpdateAccountDto) {
    return updateAccount(this.rt, user, auth, id, dto);
  }
  listCostCenters(auth: AuthContext) {
    return listCostCenters(this.rt, auth);
  }
  createCostCenter(auth: AuthContext, dto: CreateCostCenterDto) {
    return createCostCenter(this.rt, auth, dto);
  }
  updateCostCenter(auth: AuthContext, id: string, dto: UpdateCostCenterDto) {
    return updateCostCenter(this.rt, auth, id, dto);
  }
  softDeleteCostCenter(auth: AuthContext, id: string) {
    return softDeleteCostCenter(this.rt, auth, id);
  }
  listMethods() {
    return listMethods(this.rt);
  }
  listReceivables(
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
    return listReceivables(this.rt, auth, filters);
  }
  createReceivable(user: AuthUser, auth: AuthContext, dto: CreateReceivableDto) {
    return createReceivable(this.rt, user, auth, dto);
  }
  updateReceivable(auth: AuthContext, id: string, dto: UpdateReceivableDto) {
    return updateReceivable(this.rt, auth, id, dto);
  }
  receiveManual(user: AuthUser, auth: AuthContext, id: string, dto: ReceivePaymentDto = {}) {
    return receiveManual(this.rt, user, auth, id, dto);
  }
  cancelReceivable(user: AuthUser, auth: AuthContext, id: string) {
    return cancelReceivable(this.rt, user, auth, id);
  }
  refundReceivable(user: AuthUser, auth: AuthContext, id: string) {
    return refundReceivable(this.rt, user, auth, id);
  }
  renegotiate(user: AuthUser, auth: AuthContext, id: string, dto: RenegotiateDto) {
    return renegotiate(this.rt, user, auth, id, dto);
  }
  installments(user: AuthUser, auth: AuthContext, id: string, dto: InstallmentsDto) {
    return installments(this.rt, user, auth, id, dto);
  }
  listPayables(auth: AuthContext) {
    return listPayables(this.rt, auth);
  }
  createPayable(user: AuthUser, auth: AuthContext, dto: CreatePayableDto) {
    return createPayable(this.rt, user, auth, dto);
  }
  updatePayable(auth: AuthContext, id: string, dto: UpdatePayableDto) {
    return updatePayable(this.rt, auth, id, dto);
  }
  cancelPayable(user: AuthUser, auth: AuthContext, id: string) {
    return cancelPayable(this.rt, user, auth, id);
  }
  payPayable(user: AuthUser, auth: AuthContext, id: string) {
    return payPayable(this.rt, user, auth, id);
  }
  listSubscriptions(auth: AuthContext, studentId?: string) {
    return listSubscriptions(this.rt, auth, studentId);
  }
  ensureSubscriptionFromPlanName(params: {
    companyId: string;
    studentId: string;
    unitId?: string | null;
    planName?: string | null;
  }) {
    return ensureSubscriptionFromPlanName(this.rt, params);
  }
  syncSubscriptionsFromStudentPlans(auth: AuthContext) {
    return syncSubscriptionsFromStudentPlans(this.rt, auth);
  }
  createSubscription(user: AuthUser, auth: AuthContext, dto: CreateSubscriptionDto) {
    return createSubscription(this.rt, user, auth, dto);
  }
  createPix(user: AuthUser, auth: AuthContext, dto: CreatePixDto) {
    return createPix(this.rt, user, auth, dto);
  }
  handleWebhook(provider: string, headers: Record<string, string>, rawBody: string) {
    return handleWebhook(this.rt, provider, headers, rawBody);
  }
  confirmByExternalId(
    gateway: string,
    externalId: string,
    event: { amount: number; paidAt: string | null; receivableId?: string | null },
  ) {
    return confirmByExternalId(this.rt, gateway, externalId, event);
  }
  cashflow(auth: AuthContext, from?: string, to?: string) {
    return cashflow(this.rt, auth, from, to);
  }
  cashflowSummary(
    auth: AuthContext,
    range?: string,
    from?: string,
    to?: string,
  ): Promise<CashflowSummary> {
    return cashflowSummary(this.rt, auth, range, from, to);
  }
  openCashSession(user: AuthUser, auth: AuthContext, dto: OpenCashSessionDto) {
    return openCashSession(this.rt, user, auth, dto);
  }
  currentCashSession(auth: AuthContext, unitId?: string) {
    return currentCashSession(this.rt, auth, unitId);
  }
  sangriaCashSession(user: AuthUser, auth: AuthContext, id: string, dto: CashSessionAmountDto) {
    return sangriaCashSession(this.rt, user, auth, id, dto);
  }
  supplyCashSession(user: AuthUser, auth: AuthContext, id: string, dto: CashSessionAmountDto) {
    return supplyCashSession(this.rt, user, auth, id, dto);
  }
  closeCashSession(user: AuthUser, auth: AuthContext, id: string, dto: CloseCashSessionDto) {
    return closeCashSession(this.rt, user, auth, id, dto);
  }
  cashSessionReport(auth: AuthContext, id: string) {
    return cashSessionReport(this.rt, auth, id);
  }
  delinquency(auth: AuthContext): Promise<DelinquencyReport> {
    return delinquency(this.rt, auth);
  }
  dueAlerts(auth: AuthContext, daysCsv?: string): Promise<DueAlertItem[]> {
    return dueAlerts(this.rt, auth, daysCsv);
  }
  deleteCashflowDay(user: AuthUser, auth: AuthContext, date: string) {
    return deleteCashflowDay(this.rt, user, auth, date);
  }
  dre(auth: AuthContext, from?: string, to?: string) {
    return dre(this.rt, auth, from, to);
  }
  importReconciliation(user: AuthUser, auth: AuthContext, dto: ReconciliationImportDto) {
    return importReconciliation(this.rt, user, auth, dto);
  }
  autoMatch(companyId: string) {
    return autoMatch(this.rt, companyId);
  }
  onContractSigned(payload: ContractSignedEvent) {
    return onContractSigned(this.rt, payload);
  }
  createReceivableForEnrollmentRenewal(input: {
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
  }) {
    return createReceivableForEnrollmentRenewal(this.rt, input);
  }
  /** User-triggered: limited to the companies the caller can access. */
  renewDueSubscriptions(auth: AuthContext) {
    return renewDueSubscriptions(this.rt, companyIds(auth));
  }
  /** Worker-triggered: covers every company. */
  renewAllDueSubscriptions() {
    return renewDueSubscriptions(this.rt, null);
  }
  resolveLojaCostCenterId(companyId: string): Promise<string | null> {
    return resolveLojaCostCenterId(this.rt, companyId);
  }
  registerPosSalePayment(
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
    return registerPosSalePayment(this.rt, user, auth, input);
  }
  createPayableForPurchase(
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
    return createPayableForPurchase(this.rt, user, auth, input);
  }
}
