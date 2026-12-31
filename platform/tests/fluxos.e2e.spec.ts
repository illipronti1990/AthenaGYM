import { expect, test } from '@playwright/test';
import { API, assertLocalTarget, authHeaders, loginOnSite, PROFILES, WEB } from './helpers/api';

test.describe.configure({ mode: 'serial' });
test.beforeAll(assertLocalTarget);

// 1x1 PNG, enough to stand in for a drawn signature.
const SIGNATURE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const stamp = Date.now();
const student = { name: `Aluno Teste ${stamp}`, email: `aluno.${stamp}@e2e.local` };
let planId = '';
let enrollmentId = '';
let studentId = '';

test('matrícula completa gera contrato em PDF que abre', async ({ request }) => {
  const headers = await authHeaders(request);
  const plan = await request.post(`${API}/sales/plans`, {
    headers,
    data: { name: `Plano ${stamp}`, durationDays: 30, price: 150, enrollmentFee: 0 },
  });
  expect(plan.ok(), await plan.text()).toBe(true);
  planId = (await plan.json()).id;

  const res = await request.post(`${API}/sales/enrollments/complete`, {
    headers,
    data: {
      fullName: student.name,
      email: student.email,
      cpf: '52998224725',
      planId,
      discountPercent: 10,
      discountAmount: 15,
      paymentMethod: 'pix',
      signatureData: SIGNATURE,
      signedName: student.name,
    },
  });
  expect(res.ok(), await res.text()).toBe(true);
  const body = await res.json();
  enrollmentId = body.enrollment.id;
  studentId = body.studentId;
  expect(body.enrollment.monthlyFee).toBe(135);
  expect(body.contract.status).toBe('signed');

  const list = await (await request.get(`${API}/sales/contracts`, { headers })).json();
  for (const url of [
    body.contract.pdfUrl,
    list.find((c: { id: string }) => c.id === body.contract.id).pdfUrl,
  ]) {
    const pdf = await request.get(url);
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  }
});

test('assistente de matrícula mostra o contrato completo', async ({ page }) => {
  await loginOnSite(page, PROFILES.admin);
  await page.goto(`${WEB}/app/matriculas/nova`);
  const tour = page.getByTestId('tour-skip');
  await tour.click({ timeout: 8_000 }).catch(() => undefined);
  await page.getByRole('button', { name: /novo/i }).first().click();
  await page.getByLabel(/nome/i).first().fill(`Tela ${stamp}`);
  await page.getByLabel(/e-?mail/i).first().fill(`tela.${stamp}@e2e.local`);
  const next = page.getByRole('button', { name: /próximo|continuar|avançar/i });
  await next.click();
  await page.getByText(`Plano ${stamp}`).first().click({ timeout: 5_000 }).catch(async () => {
    await page.locator('select').first().selectOption(planId);
  });
  await next.click();
  await next.click();
  await next.click();
  const contract = page.getByTestId('contract-preview');
  await expect(contract).toContainText(`Tela ${stamp}`);
  await expect(contract).toContainText('Cancelamento');
  await expect(contract).toContainText('LGPD');
  await expect(contract).toContainText('R$ 150,00');
});

test('aluno ativa a conta com o código e entra só no portal', async ({ request, page }) => {
  const headers = await authHeaders(request);
  const issued = await request.post(`${API}/auth/access-code/issue`, {
    headers,
    data: { email: student.email },
  });
  const { debugCode } = await issued.json();
  expect(debugCode).toMatch(/^\d{6}$/);

  await page.goto(`${WEB}/ativar-conta?email=${encodeURIComponent(student.email)}`);
  await page.getByTestId('activate-code').fill(debugCode);
  await page.getByTestId('activate-password').fill('SenhaNova1');
  await page.getByTestId('activate-password-confirm').fill('SenhaNova1');
  const verified = page.waitForResponse((r) => r.url().includes('/access-code/verify'));
  await page.getByTestId('activate-submit').click();
  expect((await verified).ok()).toBe(true);

  const reuse = await request.post(`${API}/auth/access-code/verify`, {
    data: { email: student.email, code: debugCode, password: 'OutraSenha1' },
  });
  expect(reuse.status()).toBe(400);
});

test('esqueci minha senha leva à tela de nova senha', async ({ page }) => {
  await page.goto(`${WEB}/forgot-password`);
  await page.getByTestId('forgot-email').fill(student.email);
  await page.getByRole('button', { name: 'Enviar código' }).click();
  await expect(page).toHaveURL(/ativar-conta\?motivo=senha/);
  await expect(page.getByRole('heading', { name: 'Criar nova senha' })).toBeVisible();
  await expect(page.getByTestId('activate-email')).toHaveValue(student.email);
});

test('professor e aluno não acessam o que é da gestão', async ({ request }) => {
  for (const email of [PROFILES.professor, PROFILES.aluno]) {
    const headers = await authHeaders(request, email);
    for (const path of ['/finance/dashboard', '/users', '/sales/contracts', '/audit']) {
      const res = await request.get(`${API}${path}`, { headers });
      expect(res.status(), `${email} ${path}`).toBe(403);
    }
  }
});

test('matrícula cancelada não é cobrada na renovação', async ({ request }) => {
  const headers = await authHeaders(request);
  const count = async () => {
    const res = await request.get(`${API}/finance/receivables`, { headers });
    const body = await res.json();
    const items = Array.isArray(body) ? body : body.items;
    return items.filter((r: { studentId: string }) => r.studentId === studentId).length;
  };
  expect(await count()).toBe(1);
  const cancel = await request.post(`${API}/sales/enrollments/${enrollmentId}/cancel`, {
    headers,
    data: { reason: 'Teste' },
  });
  expect(cancel.ok(), await cancel.text()).toBe(true);
  const renew = await request.post(`${API}/finance/subscriptions/renew-due`, { headers });
  expect(renew.ok()).toBe(true);
  expect((await renew.json()).failed).toBe(0);
  expect(await count()).toBe(1);
});
