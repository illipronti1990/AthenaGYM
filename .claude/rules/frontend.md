---
paths:
  - "platform/apps/web/**"
  - "platform/packages/ui/**"
---

# Frontend (Next.js 15, App Router)

## Onde fica cada coisa

- `src/app/**/page.tsx`: rota. Server Component fino: valida a sessão, monta o layout e renderiza um painel.
- `src/modules/<area>/components`: telas e componentes da área.
- `src/modules/<area>/services/<area>Api.ts`: chamadas à API.
- `src/components`: só o que várias áreas usam (`ux/`, `layout/`, `auth/`).
- `packages/ui` (`@movvo/ui`): componentes visuais genéricos, sem regra de negócio nem chamada à API.
- `packages/shared` (`@movvo/shared`): tipos e regras usados pelo site e pela API.

## Dados

- O site **não acessa o banco**: toda leitura e gravação passa pela API NestJS, que aplica permissões, filtro por
  empresa e auditoria. O Supabase no site serve só para a sessão de login.
- Não crie Server Actions nem camadas de acesso a dados no site.
- Na página, use `requireAccessToken()` e passe o token ao painel.
- Não chame `fetch` dentro de componentes: crie a função no `services` da área. Em código novo, leia a resposta
  com `readApiResponse`, que já traz mensagens de erro em português.
- Validação no cliente só melhora a experiência. A regra que vale fica no DTO da API.

## Componentes

- Server Component por padrão. Use `"use client"` só para estado, efeitos, eventos ou APIs do navegador.
- Antes de criar um componente, procure em `@movvo/ui`. Não adicione outra biblioteca de UI ou de formulários
  sem pedir autorização.
- Formulários: `Form`, `FormSection`, `FormRow`, `FormInput` e os campos com máscara (`CpfInput`, `PhoneInput`).
- Tabelas: `MovvoDataGrid`. Avisos: `useToast`. Confirmação de ação destrutiva: `useConfirm`.
- Trate sempre carregando, vazio e erro.
- Componentes pequenos, com uma responsabilidade. Carregue telas pesadas (gráficos, editores) com
  `next/dynamic`.

## Estilo

- Tailwind e as variáveis do tema (`var(--muted)`, `var(--border)`, `var(--gold)`), para funcionar nos temas
  claro e escuro. Evite cor fixa e `style={{ }}`, exceto para valores calculados.
- Campos com `label`, e ações acessíveis pelo teclado.

## TypeScript e nomes

- Sem `any`. Tipos de resposta da API vêm de `@movvo/shared`.
- Eventos `handleX`, booleanos `isX`/`hasX`/`canX`, hooks `useX`.
- Textos da interface em português do Brasil.

## Segurança

- Nada secreto em variáveis `NEXT_PUBLIC_*`: elas vão para o navegador.
- Esconder um botão ou menu não é controle de acesso. A permissão precisa existir na API.

## Antes de concluir

- Rode `pnpm lint` e `pnpm --filter @movvo/web build` em `platform/`.
