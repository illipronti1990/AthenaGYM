import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { calcReceivableNet, type AuthContext } from '@movvo/shared';
import { AuthUser } from '../auth/auth.types';
import { CreatePixDto } from './dto/finance.dto';
import { PAYMENT_CONFIRMED, PAYMENT_CREATED, PaymentConfirmedEvent } from './events/finance.events';
import { companyIds, type FinanceRuntime } from './finance.runtime';
import { getPaymentProvider, payloadHash } from './payments/payment-provider';

export async function emitPaymentConfirmed(rt: FinanceRuntime, event: PaymentConfirmedEvent) {
  await rt.repo.insertOutbox({
    company_id: event.companyId,
    aggregate_type: 'receivable',
    aggregate_id: event.receivableId,
    event_type: PAYMENT_CONFIRMED,
    payload: event,
    status: 'pending',
  });
  rt.events.emit(PAYMENT_CONFIRMED, event);
}

export async function createPix(
  rt: FinanceRuntime,
  user: AuthUser,
  auth: AuthContext,
  dto: CreatePixDto,
) {
  const rec = await rt.repo.getReceivable(dto.receivableId);
  if (!rec) throw new NotFoundException('Receivable not found');
  companyIds(auth, rec.companyId);
  if (rec.status === 'paid') throw new BadRequestException('Already paid');
  const gateway = dto.gateway || 'stub';
  const idempotencyKey = `pix:${dto.receivableId}:${gateway}`;
  const existing = await rt.repo.getTransactionByIdempotency(idempotencyKey);
  if (existing) return existing;

  const amount = calcReceivableNet(rec);
  const provider = getPaymentProvider(gateway);
  const charge = await provider.createPixCharge({
    companyId: rec.companyId,
    amount,
    description: rec.description,
    receivableId: rec.id,
  });
  const tx = await rt.repo.insertTransaction({
    company_id: rec.companyId,
    receivable_id: rec.id,
    subscription_id: rec.subscriptionId,
    gateway,
    external_id: charge.externalId,
    idempotency_key: idempotencyKey,
    status: 'pending',
    amount,
    qr_code: charge.qrCode,
    copy_paste: charge.copyPaste,
  });
  if (rec.status === 'open' || rec.status === 'overdue') {
    await rt.repo.updateReceivable(rec.id, { status: 'pix_generated' });
  }
  await rt.repo.insertOutbox({
    company_id: rec.companyId,
    aggregate_type: 'payment_transaction',
    aggregate_id: tx.id,
    event_type: PAYMENT_CREATED,
    payload: { transactionId: tx.id, receivableId: rec.id, gateway },
    status: 'pending',
  });
  rt.events.emit(PAYMENT_CREATED, { transactionId: tx.id, receivableId: rec.id });
  await rt.audit.log({
    companyId: rec.companyId,
    userId: user.id,
    module: 'finance',
    action: 'create_pix',
    entity: 'payment_transaction',
    entityId: tx.id,
  });
  return tx;
}

export async function confirmByExternalId(
  rt: FinanceRuntime,
  gateway: string,
  externalId: string,
  event: { amount: number; paidAt: string | null; receivableId?: string | null },
) {
  let tx = await rt.repo.getTransactionByExternal(gateway, externalId);
  if (!tx && event.receivableId) {
    const idempotencyKey = `pix:${event.receivableId}:${gateway}`;
    tx = await rt.repo.getTransactionByIdempotency(idempotencyKey);
  }
  if (!tx) return null;
  if (tx.status === 'paid') return tx;

  const paidAt = event.paidAt || new Date().toISOString();
  const updatedTx = await rt.repo.updateTransaction(tx.id, {
    status: 'paid',
    paid_at: paidAt,
  });
  if (tx.receivableId) {
    const rec = await rt.repo.getReceivable(tx.receivableId);
    if (rec && rec.status !== 'paid') {
      await rt.repo.updateReceivable(tx.receivableId, {
        status: 'paid',
        paid_at: paidAt,
      });
      await rt.repo.insertCashMovement({
        company_id: rec.companyId,
        unit_id: rec.unitId,
        cost_center_id: rec.costCenterId,
        movement_date: paidAt.slice(0, 10),
        direction: 'in',
        amount: event.amount || calcReceivableNet(rec),
        description: `PIX ${rec.description}`,
        source_type: 'payment_transaction',
        source_id: tx.id,
      });
      const n = await rt.repo.countInvoice(rec.companyId);
      await rt.repo.insertInvoice({
        company_id: rec.companyId,
        receivable_id: rec.id,
        student_id: rec.studentId,
        invoice_number: `INV-${new Date().getFullYear()}-${String(n + 1).padStart(5, '0')}`,
        amount: event.amount || calcReceivableNet(rec),
        status: 'issued',
        issued_at: paidAt,
      });
      await emitPaymentConfirmed(rt, {
        companyId: rec.companyId,
        receivableId: rec.id,
        transactionId: tx.id,
        studentId: rec.studentId,
        subscriptionId: rec.subscriptionId,
        amount: event.amount || calcReceivableNet(rec),
        paidAt,
      });
    }
  }
  return updatedTx;
}

export async function handleWebhook(
  rt: FinanceRuntime,
  provider: string,
  headers: Record<string, string>,
  rawBody: string,
) {
  const gateway = getPaymentProvider(provider);
  if (!gateway.verifySignature(headers, rawBody)) {
    throw new UnauthorizedException('Invalid webhook signature');
  }
  const hash = payloadHash(rawBody);
  const dup = await rt.repo.findWebhookReceipt(provider, hash);
  if (dup) return { ok: true, duplicate: true };

  const event = await gateway.parseWebhook(headers, rawBody);
  await rt.repo.insertWebhookReceipt({
    provider,
    signature: headers['x-movvo-signature'] || headers['asaas-access-token'] || null,
    payload_hash: hash,
    external_id: event.externalId || null,
  });

  await rt.repo.insertOutbox({
    company_id: null,
    aggregate_type: 'webhook',
    aggregate_id: null,
    event_type: `webhook.${provider}`,
    payload: { provider, ...event },
    status: 'pending',
  });

  if (event.status === 'paid' && event.externalId) {
    await confirmByExternalId(rt, provider, event.externalId, event);
  }
  return { ok: true, duplicate: false };
}
