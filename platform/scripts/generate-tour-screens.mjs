import { writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../apps/web/public/tour');

function frame(title, bodySvg) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="560" viewBox="0 0 960 560" role="img" aria-label="${title}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0c0c0c"/>
      <stop offset="100%" stop-color="#1a1410"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#c9a227"/>
      <stop offset="100%" stop-color="#f0d36a"/>
    </linearGradient>
  </defs>
  <rect width="960" height="560" rx="18" fill="url(#bg)"/>
  <rect x="0" y="0" width="960" height="48" fill="#111"/>
  <circle cx="28" cy="24" r="6" fill="#ff5f57"/>
  <circle cx="48" cy="24" r="6" fill="#febc2e"/>
  <circle cx="68" cy="24" r="6" fill="#28c840"/>
  <text x="96" y="30" fill="#c9a227" font-family="Segoe UI,Arial,sans-serif" font-size="14" font-weight="700">Movvo ERP · ${title}</text>
  <rect x="16" y="64" width="180" height="480" rx="12" fill="#161616" stroke="#2a2a2a"/>
  <rect x="36" y="88" width="100" height="10" rx="5" fill="url(#gold)"/>
  <rect x="36" y="120" width="140" height="8" rx="4" fill="#333"/>
  <rect x="36" y="144" width="120" height="8" rx="4" fill="#2a2a2a"/>
  <rect x="36" y="168" width="130" height="8" rx="4" fill="#2a2a2a"/>
  <rect x="36" y="192" width="110" height="8" rx="4" fill="#2a2a2a"/>
  <rect x="212" y="64" width="732" height="480" rx="12" fill="#121212" stroke="#2a2a2a"/>
  ${bodySvg}
</svg>`;
}

const screens = {
  welcome: frame(
    'Dashboard',
    `
    <text x="240" y="110" fill="#f5f5f5" font-family="Segoe UI,Arial,sans-serif" font-size="28" font-weight="700">Centro de comando</text>
    <text x="240" y="142" fill="#9ca3af" font-family="Segoe UI,Arial,sans-serif" font-size="14">KPIs, alertas e atalhos da academia</text>
    <rect x="240" y="170" width="200" height="100" rx="12" fill="#1b1b1b" stroke="#333"/>
    <text x="260" y="205" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Alunos ativos</text>
    <text x="260" y="240" fill="#f0d36a" font-size="32" font-weight="700" font-family="Segoe UI,Arial,sans-serif">842</text>
    <rect x="460" y="170" width="200" height="100" rx="12" fill="#1b1b1b" stroke="#333"/>
    <text x="480" y="205" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Receita do mês</text>
    <text x="480" y="240" fill="#34d399" font-size="28" font-weight="700" font-family="Segoe UI,Arial,sans-serif">R$ 48k</text>
    <rect x="680" y="170" width="220" height="100" rx="12" fill="#1b1b1b" stroke="#333"/>
    <text x="700" y="205" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Check-ins hoje</text>
    <text x="700" y="240" fill="#f5f5f5" font-size="32" font-weight="700" font-family="Segoe UI,Arial,sans-serif">126</text>
    <rect x="240" y="296" width="660" height="200" rx="12" fill="#171717" stroke="#2f2f2f"/>
    <polyline points="270,450 340,390 410,410 480,350 550,370 620,320 690,340 760,300 840,310" fill="none" stroke="#c9a227" stroke-width="3"/>
    `,
  ),
  settings: frame(
    'Configurações',
    `
    <text x="240" y="110" fill="#f5f5f5" font-family="Segoe UI,Arial,sans-serif" font-size="26" font-weight="700">Dados da academia</text>
    <rect x="240" y="140" width="320" height="54" rx="10" fill="#1a1a1a" stroke="#333"/>
    <text x="256" y="162" fill="#9ca3af" font-size="11" font-family="Segoe UI,Arial,sans-serif">Nome fantasia</text>
    <text x="256" y="182" fill="#f5f5f5" font-size="14" font-family="Segoe UI,Arial,sans-serif">Athena Academia Matriz</text>
    <rect x="580" y="140" width="320" height="54" rx="10" fill="#1a1a1a" stroke="#333"/>
    <text x="596" y="162" fill="#9ca3af" font-size="11" font-family="Segoe UI,Arial,sans-serif">CNPJ</text>
    <text x="596" y="182" fill="#f5f5f5" font-size="14" font-family="Segoe UI,Arial,sans-serif">12.345.678/0001-90</text>
    <rect x="240" y="214" width="660" height="54" rx="10" fill="#1a1a1a" stroke="#333"/>
    <text x="256" y="236" fill="#9ca3af" font-size="11" font-family="Segoe UI,Arial,sans-serif">Unidade principal</text>
    <text x="256" y="256" fill="#f5f5f5" font-size="14" font-family="Segoe UI,Arial,sans-serif">Matriz · São Paulo/SP</text>
    <rect x="240" y="300" width="200" height="44" rx="10" fill="#c9a227"/>
    <text x="290" y="328" fill="#111" font-size="14" font-weight="700" font-family="Segoe UI,Arial,sans-serif">Salvar alterações</text>
    `,
  ),
  trainers: frame(
    'Professores',
    `
    <text x="240" y="110" fill="#f5f5f5" font-family="Segoe UI,Arial,sans-serif" font-size="26" font-weight="700">Equipe de professores</text>
    <rect x="700" y="86" width="200" height="40" rx="10" fill="#c9a227"/>
    <text x="730" y="112" fill="#111" font-size="13" font-weight="700" font-family="Segoe UI,Arial,sans-serif">+ Convidar professor</text>
    ${[0, 1, 2, 3]
      .map((i) => {
        const y = 150 + i * 70;
        const names = ['Ana Souza', 'Bruno Lima', 'Carla Dias', 'Diego Nunes'];
        return `<rect x="240" y="${y}" width="660" height="58" rx="12" fill="#171717" stroke="#2c2c2c"/>
        <circle cx="276" cy="${y + 29}" r="18" fill="#2a2218" stroke="#c9a227"/>
        <text x="312" y="${y + 26}" fill="#f5f5f5" font-size="15" font-weight="600" font-family="Segoe UI,Arial,sans-serif">${names[i]}</text>
        <text x="312" y="${y + 46}" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Personal · Agenda ativa</text>
        <rect x="780" y="${y + 16}" width="90" height="26" rx="8" fill="#1f2a1f"/><text x="800" y="${y + 34}" fill="#34d399" font-size="11" font-family="Segoe UI,Arial,sans-serif">Ativo</text>`;
      })
      .join('')}
    `,
  ),
  students: frame(
    'Alunos',
    `
    <text x="240" y="110" fill="#f5f5f5" font-family="Segoe UI,Arial,sans-serif" font-size="26" font-weight="700">Cadastro de alunos</text>
    <rect x="240" y="130" width="420" height="40" rx="10" fill="#1a1a1a" stroke="#333"/>
    <text x="260" y="156" fill="#6b7280" font-size="13" font-family="Segoe UI,Arial,sans-serif">Buscar por nome, CPF ou matrícula…</text>
    <rect x="680" y="130" width="220" height="40" rx="10" fill="#c9a227"/>
    <text x="720" y="156" fill="#111" font-size="13" font-weight="700" font-family="Segoe UI,Arial,sans-serif">+ Novo aluno</text>
    <rect x="240" y="190" width="660" height="300" rx="12" fill="#151515" stroke="#2a2a2a"/>
    <rect x="240" y="190" width="660" height="42" fill="#1c1c1c"/>
    <text x="260" y="216" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Aluno</text>
    <text x="480" y="216" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Plano</text>
    <text x="680" y="216" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Status</text>
    ${['Marina Costa|Mensal|Ativo', 'João Pedro|Trimestral|Ativo', 'Lia Fernandes|Anual|Pendente']
      .map((row, i) => {
        const [n, p, s] = row.split('|');
        const y = 250 + i * 50;
        return `<text x="260" y="${y}" fill="#f5f5f5" font-size="14" font-family="Segoe UI,Arial,sans-serif">${n}</text>
        <text x="480" y="${y}" fill="#d1d5db" font-size="13" font-family="Segoe UI,Arial,sans-serif">${p}</text>
        <text x="680" y="${y}" fill="${s === 'Ativo' ? '#34d399' : '#fbbf24'}" font-size="13" font-family="Segoe UI,Arial,sans-serif">${s}</text>`;
      })
      .join('')}
    `,
  ),
  finance: frame(
    'Financeiro',
    `
    <text x="240" y="110" fill="#f5f5f5" font-family="Segoe UI,Arial,sans-serif" font-size="26" font-weight="700">Recebíveis do dia</text>
    <rect x="240" y="140" width="210" height="90" rx="12" fill="#171717" stroke="#2c2c2c"/>
    <text x="260" y="170" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">A receber</text>
    <text x="260" y="205" fill="#f0d36a" font-size="26" font-weight="700" font-family="Segoe UI,Arial,sans-serif">R$ 3.450</text>
    <rect x="470" y="140" width="210" height="90" rx="12" fill="#171717" stroke="#2c2c2c"/>
    <text x="490" y="170" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Recebido</text>
    <text x="490" y="205" fill="#34d399" font-size="26" font-weight="700" font-family="Segoe UI,Arial,sans-serif">R$ 1.890</text>
    <rect x="700" y="140" width="200" height="90" rx="12" fill="#171717" stroke="#2c2c2c"/>
    <text x="720" y="170" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Em atraso</text>
    <text x="720" y="205" fill="#f87171" font-size="26" font-weight="700" font-family="Segoe UI,Arial,sans-serif">R$ 620</text>
    <rect x="240" y="260" width="660" height="220" rx="12" fill="#151515" stroke="#2a2a2a"/>
    <text x="260" y="300" fill="#f5f5f5" font-size="14" font-family="Segoe UI,Arial,sans-serif">Mensalidade · Plano Gold</text>
    <text x="780" y="300" fill="#c9a227" font-size="14" font-weight="700" font-family="Segoe UI,Arial,sans-serif">R$ 149,90</text>
    <text x="260" y="350" fill="#f5f5f5" font-size="14" font-family="Segoe UI,Arial,sans-serif">Mensalidade · Plano Fit</text>
    <text x="780" y="350" fill="#c9a227" font-size="14" font-weight="700" font-family="Segoe UI,Arial,sans-serif">R$ 99,90</text>
    <rect x="260" y="390" width="160" height="40" rx="10" fill="#c9a227"/>
    <text x="300" y="416" fill="#111" font-size="13" font-weight="700" font-family="Segoe UI,Arial,sans-serif">Receber agora</text>
    `,
  ),
  checkin: frame(
    'Check-in',
    `
    <text x="240" y="110" fill="#f5f5f5" font-family="Segoe UI,Arial,sans-serif" font-size="26" font-weight="700">Check-in da recepção</text>
    <rect x="240" y="140" width="420" height="70" rx="14" fill="#1a1a1a" stroke="#c9a227"/>
    <text x="260" y="170" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Buscar aluno / QR / CPF</text>
    <text x="260" y="195" fill="#f5f5f5" font-size="18" font-family="Segoe UI,Arial,sans-serif">Digite para liberar acesso…</text>
    <rect x="680" y="140" width="220" height="70" rx="14" fill="#c9a227"/>
    <text x="730" y="182" fill="#111" font-size="18" font-weight="700" font-family="Segoe UI,Arial,sans-serif">Check-in</text>
    <rect x="240" y="240" width="320" height="240" rx="14" fill="#171717" stroke="#2c2c2c"/>
    <text x="260" y="280" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Presença agora</text>
    <text x="260" y="330" fill="#f0d36a" font-size="48" font-weight="700" font-family="Segoe UI,Arial,sans-serif">48</text>
    <text x="260" y="370" fill="#9ca3af" font-size="13" font-family="Segoe UI,Arial,sans-serif">pessoas na academia</text>
    <rect x="580" y="240" width="320" height="240" rx="14" fill="#171717" stroke="#2c2c2c"/>
    <text x="600" y="280" fill="#9ca3af" font-size="12" font-family="Segoe UI,Arial,sans-serif">Últimos acessos</text>
    <text x="600" y="320" fill="#f5f5f5" font-size="14" font-family="Segoe UI,Arial,sans-serif">14:02 · Carla M.</text>
    <text x="600" y="350" fill="#f5f5f5" font-size="14" font-family="Segoe UI,Arial,sans-serif">14:01 · Rafael T.</text>
    <text x="600" y="380" fill="#f5f5f5" font-size="14" font-family="Segoe UI,Arial,sans-serif">13:58 · Sofia A.</text>
    `,
  ),
};

for (const [name, svg] of Object.entries(screens)) {
  writeFileSync(resolve(dir, `${name}.svg`), svg);
  console.log('wrote', name);
}
