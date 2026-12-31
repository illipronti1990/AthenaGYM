# Segurança

- Nunca versione nem exiba segredos: `.env*`, `login.json`, listas de usuários, tokens ou chaves.
- Toda consulta feita em nome de um usuário deve filtrar pelas empresas dele (`auth.companyIds`). A API usa a
  service role, que ignora o RLS.
- Rotas novas precisam de `JwtAuthGuard`, `PermissionsGuard` e `@Permissions(...)`. `@Permissions` com vários
  valores exige **qualquer um** deles, não todos.
- Criação e ativação de contas passam por `AccountAccessService`. Nunca altere empresa, status ou senha de uma
  conta existente de forma implícita.
- `DEV_AUTH_ENABLED` e `NEXT_PUBLIC_DEV_AUTH` são sempre `false` em produção.
