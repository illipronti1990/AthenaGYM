import { expect, test } from '@playwright/test';
import { API, assertLocalTarget, authHeaders, loginOnSite, PROFILES, WEB } from './helpers/api';

test.describe.configure({ mode: 'serial' });
test.beforeAll(assertLocalTarget);

const description = `Mensalidade Pix ${Date.now()}`;
const key = 'financeiro@box-teste.com.br';

test('chave Pix inválida é recusada ao salvar', async ({ request }) => {
  const headers = await authHeaders(request);
  const res = await request.post(`${API}/finance/accounts`, {
    headers,
    data: { bankName: 'Banco Errado', pixKey: '529.982.247-26' },
  });
  expect(res.status()).toBe(400);
  expect(await res.text()).toContain('Chave Pix inválida');
});

test('cobrança por Pix usa a chave da academia e mostra o QR Code', async ({ request, page }) => {
  const headers = await authHeaders(request);
  const accounts = await (await request.get(`${API}/finance/accounts`, { headers })).json();
  // The seed may bring accounts of its own: only the test key must be active for Pix.
  for (const a of accounts) {
    const cleared = await request.patch(`${API}/finance/accounts/${a.id}`, { headers, data: { pixKey: '' } });
    expect(cleared.ok(), await cleared.text()).toBe(true);
  }
  const due = new Date().toISOString().slice(0, 10);
  const created = await request.post(`${API}/finance/receivables`, {
    headers,
    data: { description, amount: 129.9, dueDate: due },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const receivable = await created.json();

  const withoutKey = await request.post(`${API}/finance/pix`, { headers, data: { receivableId: receivable.id } });
  expect(withoutKey.status()).toBe(400);
  expect(await withoutKey.text()).toContain('Cadastre a chave Pix');

  const account = await request.post(`${API}/finance/accounts`, { headers, data: { bankName: 'Banco Teste', pixKey: key } });
  expect(account.ok(), await account.text()).toBe(true);

  await loginOnSite(page, PROFILES.admin);
  await page.goto(`${WEB}/app/financeiro/receber`);
  const tour = page.getByTestId('tour-skip');
  await tour.click({ timeout: 5_000 }).catch(() => undefined);
  await page.getByPlaceholder(/buscar|pesquisar/i).last().fill(description);
  const row = page.getByRole('row', { name: new RegExp(description) });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Ações' }).click();
  await page.getByText('Gerar PIX', { exact: true }).click();

  const code = page.getByTestId('pix-code');
  await expect(code).toHaveValue(new RegExp(`^000201.*br\\.gov\\.bcb\\.pix.*${key}.*5406129\\.90.*6304[0-9A-F]{4}$`));
  await expect(page.getByAltText('QR Code do Pix')).toBeVisible();
  await page.screenshot({ path: 'test-results/pix.png' });

  await page.getByRole('button', { name: 'Já recebi' }).click();
  await page.getByTestId('payment-modal-form').getByRole('button', { name: 'Confirmar recebimento' }).click();
  await expect
    .poll(async () => {
      const list = await (await request.get(`${API}/finance/receivables`, { headers })).json();
      return (list.items || list).find((r: { id: string }) => r.id === receivable.id)?.status;
    })
    .toBe('paid');
});

test('modalidades prontas entram sem duplicar', async ({ request, page }) => {
  const headers = await authHeaders(request);
  await loginOnSite(page, PROFILES.admin);
  await page.goto(`${WEB}/app/agenda/modalidades`);
  await page.getByTestId('tour-skip').click({ timeout: 5_000 }).catch(() => undefined);
  await page.getByTestId('sport-preset-select').selectOption('lutas');
  await page.getByTestId('sport-preset-apply').click();
  await expect(page.getByTestId('modalities-list').getByText('Muay thai')).toBeVisible();
  await page.screenshot({ path: 'test-results/modalidades.png' });

  const again = await request.post(`${API}/modalities/preset`, { headers, data: { presetId: 'lutas' } });
  expect(again.ok(), await again.text()).toBe(true);
  const names = (await again.json()).map((m: { name: string }) => m.name);
  expect(names.filter((n: string) => n === 'Muay thai')).toHaveLength(1);

  const unknown = await request.post(`${API}/modalities/preset`, { headers, data: { presetId: 'xadrez' } });
  expect(unknown.status()).toBe(400);
});

test('site fala com todos os esportes e não anuncia o que não existe', async ({ page }) => {
  await page.goto(WEB);
  await expect(page.getByTestId('sport-crossfit')).toBeVisible();
  await expect(page.getByTestId('sport-lutas')).toBeVisible();
  await expect(page.getByTestId('integration-pix')).toContainText('Disponível');
  for (const id of ['wellhub', 'totalpass', 'mercadopago', 'asaas', 'whatsapp']) {
    await expect(page.getByTestId(`integration-${id}`)).toContainText('Em breve');
  }
  await page.screenshot({ path: 'test-results/site.png' });
  await page.getByTestId('sports').screenshot({ path: 'test-results/site-esportes.png' });
  await page.goto(`${WEB}/demonstracao`);
  await expect(page.getByTestId('demo-business').getByRole('option', { name: 'Lutas e artes marciais' })).toHaveCount(1);
});
