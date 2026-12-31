'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  PLAN_TYPE_LABELS,
  type GymIdentity,
  type Plan,
  type PlanType,
  type StudentListItem,
} from '@movvo/shared';
import {
  Button,
  FormInput,
  FormRow,
  FormSection,
  FormSelect,
  PhoneInput,
  CpfInput,
  SignaturePad,
  Wizard,
  formatCurrencyBRL,
  formatPhoneMask,
  type WizardStep,
} from '@movvo/ui';
import { listAlunos } from '@/modules/alunos/services/alunosApi';
import { matriculasApi } from '../services/matriculasApi';
import { apiGetMe } from '@/services/api';
import { useToast } from '@/components/ui/Toast';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { ContractPreview } from './ContractPreview';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

const PAYMENT_OPTIONS = [
  { value: 'pix', label: 'PIX' },
  { value: 'cartao', label: 'Cartão' },
  { value: 'boleto', label: 'Boleto' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'debito_automatico', label: 'Débito automático' },
  { value: 'outros', label: 'Outros' },
] as const;

function isPartnerPassPlan(name: string) {
  const n = name.toLowerCase();
  return n.includes('gympass') || n.includes('totalpass') || n.includes('wellhub');
}

const STEPS: WizardStep[] = [
  { id: 'student', title: 'Aluno', description: 'Buscar ou cadastrar' },
  { id: 'plan', title: 'Plano', description: 'Escolher o plano' },
  { id: 'extras', title: 'Detalhes', description: 'Desconto' },
  { id: 'payment', title: 'Pagamento', description: 'Forma de pagamento' },
  { id: 'contract', title: 'Contrato', description: 'Revisar e assinar' },
  { id: 'done', title: 'Concluir', description: 'Finalizar matrícula' },
];

const DRAFT_KEY = 'movvo_enrollment_wizard_draft';

export function EnrollmentWizard({
  accessToken,
  unitId,
}: {
  accessToken: string;
  unitId: string;
}) {
  const router = useRouter();
  const { push } = useToast();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [gym, setGym] = useState<GymIdentity | null>(null);
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [mode, setMode] = useState<'search' | 'new'>('search');
  const [studentId, setStudentId] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [planId, setPlanId] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('pix');
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [resolvedUnitId, setResolvedUnitId] = useState(unitId);

  useUnsavedChanges(dirty && step < STEPS.length - 1);

  useEffect(() => {
    void matriculasApi
      .gymIdentity(accessToken)
      .then(setGym)
      .catch((e) => push(e instanceof Error ? e.message : 'Falha ao carregar o contrato', 'error'));
    void Promise.all([
      matriculasApi.plans(accessToken),
      listAlunos(accessToken, { pageSize: '50' }),
    ])
      .then(([p, s]) => {
        setPlans(p.filter((x) => x.active !== false));
        setStudents(s.items || []);
      })
      .catch((e) => push(e instanceof Error ? e.message : 'Falha ao carregar', 'error'));

    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as Record<string, unknown>;
        if (typeof d.fullName === 'string') setFullName(d.fullName);
        if (typeof d.phone === 'string') setPhone(formatPhoneMask(d.phone));
        if (typeof d.email === 'string') setEmail(d.email);
        if (typeof d.planId === 'string') setPlanId(d.planId);
        if (typeof d.discountPercent === 'number') setDiscountPercent(d.discountPercent);
        if (typeof d.paymentMethod === 'string') setPaymentMethod(d.paymentMethod);
      }
    } catch {
      /* ignore */
    }
  }, [accessToken, push]);

  useEffect(() => {
    if (isUuid(resolvedUnitId)) return;
    void apiGetMe(accessToken)
      .then((me) => {
        const resolved = [
          me.auth.defaultUnitId,
          me.profile.defaultUnitId,
          ...me.auth.unitIds,
          me.units[0]?.id,
        ].find(isUuid);
        if (resolved) setResolvedUnitId(resolved);
      })
      .catch(() => undefined);
  }, [accessToken, resolvedUnitId]);

  useEffect(() => {
    if (!dirty) return;
    sessionStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ fullName, phone, email, planId, discountPercent, paymentMethod }),
    );
  }, [dirty, fullName, phone, email, planId, discountPercent, paymentMethod]);

  const selectedPlan = useMemo(() => plans.find((p) => p.id === planId), [plans, planId]);
  const selectedStudent = useMemo(
    () => students.find((s) => s.id === studentId),
    [students, studentId],
  );
  const discountAmount = selectedPlan ? (selectedPlan.price * discountPercent) / 100 : 0;
  const finalPrice = selectedPlan ? Math.max(0, selectedPlan.price - discountAmount) : 0;

  const startDate = new Date().toISOString().slice(0, 10);
  const endDate = selectedPlan
    ? new Date(Date.parse(startDate) + selectedPlan.durationDays * 86_400_000).toISOString().slice(0, 10)
    : null;

  function markDirty() {
    setDirty(true);
  }

  const canNext =
    step === 0
      ? mode === 'search'
        ? Boolean(studentId)
        : fullName.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      : step === 1
        ? Boolean(planId)
        : step === 4
          ? Boolean(gym && signatureData)
          : true;

  async function finish() {
    if (!selectedPlan) {
      push('Selecione um plano', 'error');
      return;
    }
    setBusy(true);
    try {
      const result = await matriculasApi.complete(accessToken, {
        studentId: mode === 'search' ? studentId : undefined,
        fullName: mode === 'new' ? fullName : selectedStudent?.fullName,
        phone: mode === 'new' ? phone || undefined : undefined,
        cpf: mode === 'new' ? cpf || undefined : undefined,
        email: mode === 'new' ? email.trim() || undefined : undefined,
        unitId: isUuid(resolvedUnitId) ? resolvedUnitId : undefined,
        planId: selectedPlan.id,
        discountPercent,
        discountAmount,
        paymentMethod,
        signatureData: signatureData || undefined,
        signedName: mode === 'new' ? fullName : selectedStudent?.fullName,
      });
      sessionStorage.removeItem(DRAFT_KEY);
      setDirty(false);
      push(
        mode === 'new' && email.trim()
          ? 'Matrícula concluída. Contrato e código de acesso enviados por e-mail.'
          : 'Matrícula concluída com sucesso',
      );
      router.push(`/app/matriculas/${result.enrollment.id}`);
    } catch (e) {
      push(e instanceof Error ? e.message : 'Falha na matrícula', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Wizard
      steps={STEPS}
      current={step}
      onChange={setStep}
      busy={busy}
      canNext={canNext}
      onFinish={() => void finish()}
      finishLabel="Concluir matrícula"
    >
      {step === 0 ? (
        <FormSection title="Aluno">
          <div className="mb-3 flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === 'search' ? 'primary' : 'secondary'}
              onClick={() => setMode('search')}
            >
              Buscar aluno
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'new' ? 'primary' : 'secondary'}
              onClick={() => setMode('new')}
            >
              Novo aluno
            </Button>
          </div>
          {mode === 'search' ? (
            <FormSelect
              label="Aluno"
              value={studentId}
              onChange={(e) => {
                setStudentId(e.target.value);
                markDirty();
              }}
              options={[
                { value: '', label: 'Selecione…' },
                ...students.map((s) => ({ value: s.id, label: s.fullName })),
              ]}
            />
          ) : (
            <>
            <FormRow>
              <FormInput
                label="Nome"
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  markDirty();
                }}
              />
              <PhoneInput
                label="Telefone"
                value={phone}
                onChange={(masked) => {
                  setPhone(masked);
                  markDirty();
                }}
              />
            </FormRow>
            <FormRow>
              <CpfInput
                value={cpf}
                onChange={(masked) => {
                  setCpf(masked);
                  markDirty();
                }}
              />
              <FormInput
                label="E-mail"
                type="email"
                required
                autoComplete="email"
                placeholder="aluno@email.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  markDirty();
                }}
              />
            </FormRow>
            </>
          )}
        </FormSection>
      ) : null}

      {step === 1 ? (
        <FormSection title="Plano">
          <div className="grid gap-3 md:grid-cols-2">
            {plans.map((plan) => (
              <button
                key={plan.id}
                type="button"
                onClick={() => {
                  setPlanId(plan.id);
                  if (isPartnerPassPlan(plan.name)) setPaymentMethod('outros');
                  markDirty();
                }}
                className={`rounded-2xl border p-4 text-left transition ${
                  planId === plan.id
                    ? 'border-[var(--primary)] bg-[rgba(160,0,24,0.08)]'
                    : 'border-[var(--border)] bg-[var(--card)]'
                }`}
                data-testid={`pick-plan-${plan.id}`}
              >
                <p className="font-semibold">{plan.name}</p>
                <p className="text-sm text-[var(--muted)]">
                  {PLAN_TYPE_LABELS[plan.planType as PlanType] || plan.planType} · {plan.durationDays}{' '}
                  dias
                </p>
                <p className="mt-2 text-[var(--gold)]">{formatCurrencyBRL(plan.price)}</p>
              </button>
            ))}
          </div>
        </FormSection>
      ) : null}

      {step === 2 ? (
        <FormSection title="Detalhes">
          <FormRow>
            <FormInput
              label="Desconto (%)"
              type="number"
              min={0}
              max={100}
              value={String(discountPercent)}
              onChange={(e) => {
                setDiscountPercent(Number(e.target.value) || 0);
                markDirty();
              }}
            />
            <div>
              <p className="movvo-label">Valor final</p>
              <p className="text-xl text-[var(--gold)]">{formatCurrencyBRL(finalPrice)}</p>
            </div>
          </FormRow>
        </FormSection>
      ) : null}

      {step === 3 ? (
        <FormSection title="Pagamento">
          <FormSelect
            label="Forma de pagamento"
            value={paymentMethod}
            onChange={(e) => {
              setPaymentMethod(e.target.value);
              markDirty();
            }}
            options={[...PAYMENT_OPTIONS]}
            hint="Gympass, TotalPass e similares: use Outros."
          />
        </FormSection>
      ) : null}

      {step === 4 ? (
        <FormSection title="Contrato e assinatura">
          {selectedPlan && gym ? (
            <ContractPreview
              data={{
                gym,
                student: {
                  name: mode === 'new' ? fullName : selectedStudent?.fullName || '—',
                  cpf: mode === 'new' ? cpf : selectedStudent?.cpf,
                },
                plan: { ...selectedPlan, price: finalPrice },
                startDate,
                endDate,
                paymentMethod,
              }}
            />
          ) : (
            <p className="text-sm text-[var(--muted)]">Carregando contrato…</p>
          )}
          <div className="mt-4">
            <SignaturePad
              label="Assinatura do aluno"
              onSave={(data) => {
                setSignatureData(data);
                markDirty();
                push('Assinatura capturada');
              }}
            />
            {signatureData ? (
              <p className="mt-2 text-sm text-[var(--success)]">Assinatura pronta para envio.</p>
            ) : (
              <p className="mt-2 text-sm text-[var(--muted)]">Assine e clique em salvar no pad.</p>
            )}
          </div>
        </FormSection>
      ) : null}

      {step === 5 ? (
        <FormSection title="Resumo">
          <ul className="space-y-2 text-sm">
            <li>
              <strong>Aluno:</strong>{' '}
              {mode === 'new' ? fullName : selectedStudent?.fullName || '—'}
            </li>
            {mode === 'new' && email ? (
              <li>
                <strong>E-mail:</strong> {email}
              </li>
            ) : null}
            <li>
              <strong>Plano:</strong> {selectedPlan?.name || '—'}
            </li>
            <li>
              <strong>Valor:</strong> {formatCurrencyBRL(finalPrice)}
            </li>
            <li>
              <strong>Pagamento:</strong>{' '}
              {PAYMENT_OPTIONS.find((o) => o.value === paymentMethod)?.label || paymentMethod}
            </li>
            <li>
              <strong>Assinatura:</strong> {signatureData ? 'Registrada' : 'Pendente'}
            </li>
          </ul>
        </FormSection>
      ) : null}
    </Wizard>
  );
}
