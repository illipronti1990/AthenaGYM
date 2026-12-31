#!/usr/bin/env node
/**
 * Confere a produção depois de publicar. Só faz leituras e pedidos que devem ser recusados: não cria dados,
 * não envia e-mail e não tenta senhas.
 *
 * Uso: pnpm test:prod
 */
const WEB = process.env.SMOKE_WEB_URL || 'https://movvoerp.com.br';
const API = process.env.SMOKE_API_URL || 'https://api.movvoerp.com.br/api/v1';

const get = (url, init) =>
  fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(45_000), ...init });
const status = (url, expected, init) => async () => {
  const res = await get(url, init);
  if (res.status !== expected) throw new Error(`esperado ${expected}, veio ${res.status}`);
};
const page = (route, text) => async () => {
  const res = await get(`${WEB}${route}`);
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  if (!(await res.text()).includes(text)) throw new Error(`texto não encontrado: ${text}`);
};

const checks = {
  'site: página inicial': page('/', 'Movvo'),
  'site: login': page('/login', 'Movvo'),
  'site: planos': page('/planos', 'Movvo'),
  'site: demonstração': page('/demonstracao', 'Movvo'),
  'site: ativar conta': page('/ativar-conta', 'Ativar conta'),
  'site: criar nova senha': page('/ativar-conta?motivo=senha', 'Criar nova senha'),
  'site: esqueci minha senha': page('/forgot-password', 'Recuperar senha'),
  'site: área interna exige login': async () => {
    const res = await get(`${WEB}/app`);
    if (!/\/login/.test(res.headers.get('location') || '')) throw new Error(`HTTP ${res.status}`);
  },
  'api: banco, storage, cache e worker': async () => {
    const body = await (await get(`${API}/health`)).json();
    const bad = Object.entries(body.checks).filter(([, c]) => c.status !== 'ok');
    if (bad.length) throw new Error(bad.map(([k, c]) => `${k}=${c.status}`).join(', '));
  },
  'api: aceita chamadas do site': async () => {
    const res = await get(`${API}/branding`, { headers: { Origin: WEB } });
    if (res.headers.get('access-control-allow-origin') !== WEB) throw new Error('CORS recusou o site');
  },
  'api: alunos exigem login': status(`${API}/alunos`, 401),
  'api: financeiro exige login': status(`${API}/finance/dashboard`, 401),
  'api: contratos exigem login': status(`${API}/sales/contracts`, 401),
  'api: login de desenvolvimento desligado': status(`${API}/auth/dev-login`, 401, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'smoke@example.com', password: 'nao-existe' }),
  }),
  'api: renovação exige segredo': status(`${API}/finance/internal/renew-due`, 401, { method: 'POST' }),
};

let failed = 0;
for (const [name, check] of Object.entries(checks)) {
  try {
    await check().catch(async () => {
      // One retry absorbs a cold start; a real failure fails twice.
      await new Promise((r) => setTimeout(r, 5_000));
      await check();
    });
    console.log(`✔ ${name}`);
  } catch (e) {
    failed += 1;
    console.error(`✖ ${name}: ${e.message}`);
  }
}
console.log(failed ? `\n${failed} verificação(ões) falharam.` : '\nProdução no ar.');
process.exitCode = failed ? 1 : 0;
