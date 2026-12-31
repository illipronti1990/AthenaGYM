---
paths:
  - "platform/apps/api/src/finance/**"
  - "platform/apps/api/src/sales/**"
  - "platform/apps/worker/**"
---

# Financeiro

- Uma cobrança nunca pode ser gerada duas vezes: mantenha a reserva do vencimento
  (`claimSubscriptionRenewal`) antes de criar o recebível.
- Matrículas canceladas, congeladas ou pendentes e planos de R$ 0 não são renovados.
- A renovação automática só funciona com o mesmo `WORKER_API_SECRET` na API e no worker. Não defina esse valor
  sem autorização: ele passa a gerar cobranças reais.
- Mudanças em cobrança exigem teste em `finance-renewals.spec.ts` ou `finance.rules.spec.ts`.
