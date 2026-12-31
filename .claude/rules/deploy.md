# Deploy

- Site (`athena-gym`) e API (`athena-api`) ficam na Vercel e **não** estão conectados ao Git: o push não os
  publica. O worker (`movvo-worker`) fica no Render e é publicado a cada push na `main`.
- Push na `main` e publicação em produção exigem autorização do usuário.
- Na Vercel, publique a partir de uma cópia limpa do commit: `vercel deploy --prod --skip-domain`, teste com
  `vercel curl` e só então `vercel promote`. A API usa `vercel.api.json` no lugar de `vercel.json`.
- Antes de publicar: `pnpm test:api`, `pnpm lint` e os builds de API, web e worker.
- Depois de publicar, confira https://api.movvoerp.com.br/api/v1/health e o login do site.
