# Banco de dados (Supabase)

- O `.env` local e a produção usam o **mesmo** projeto Supabase. Enquanto for assim, trate qualquer gravação
  local como gravação em produção.
- Não rode sem autorização explícita: `pnpm test:e2e`, `pnpm dev:worker`, os scripts `seed-*`, `wipe-*`,
  `cleanup-*` e `purge-*`, nem renovação de mensalidades.
- Para conferir o banco, use apenas leitura e não exiba dados pessoais.
- Toda mudança de schema é uma migration nova em `platform/supabase/migrations`
  (`AAAAMMDD_NNNN_nome.sql`), que possa ser executada mais de uma vez. Não edite migrations já aplicadas.
- Migrations são aplicadas manualmente pelo usuário no SQL Editor. Confirme que foram aplicadas antes de
  publicar código que dependa delas.
- Confira nomes de tabelas e colunas nas migrations. Sempre trate o `error` das consultas: erros ignorados já
  esconderam colunas inexistentes. `checkins`, por exemplo, usa `created_at` e não tem `deleted_at`.
