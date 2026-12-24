# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Projeto
Curso Público: catálogo de cursos gratuitos de instituições públicas com fluxo editorial. Next.js 15 (App Router), React 19, TypeScript estrito, Prisma 6, PostgreSQL 16. Documentação e mensagens de commit em português. Node 24 é exigido (`engines`); o CI usa Node 24.

## Comandos
| Objetivo | Comando |
|---|---|
| Dependências | `npm ci` (o `postinstall` roda `prisma generate`; com `--ignore-scripts`, rode `npm run db:generate`) |
| Dev | `npm run db:start && npm run db:migrate && npm run db:seed && npm run dev` |
| Estáticos | `npm run lint`, `npm run typecheck`, `npm run build` |
| Testes sem banco | `npm test` (dados), `npm run test:domain` |
| Um teste node:test | `node --env-file-if-exists=.env --import tsx --test --test-name-pattern="trecho do nome" tests/domain.test.ts` |
| Integração | `npm run test:integration` (exige banco `_test`) |
| Validação completa | `APP_ENV=test DATABASE_URL=postgresql://…/<nome>_test npm run ci:validate` |
| Um E2E | servidor em `BASE_URL` (padrão `http://127.0.0.1:3000`) com banco preparado por `tests/prepare.ts`, depois `npx playwright test tests/site.spec.mjs -g "nome"`. `CHROMIUM_PATH` aponta um Chromium local. |
| Segredos | `npm run security:scan` |

`ci:validate` (`scripts/ci.mjs`) é o mesmo que o workflow `.github/workflows/validate.yml` executa: gera credenciais temporárias, aplica migrations, seed, todas as suites, bootstrap de editor, build, `next start` e Playwright. Scripts de teste e reset recusam rodar sem `APP_ENV=test` e um `DATABASE_URL` cujo nome de banco termine em `_test`.

Os E2E regravam as capturas versionadas em `screenshots/mvp/`. Reverta-as (`git checkout -- screenshots`) se a mudança não for visual.

## Arquitetura
Monólito modular. Fronteiras:
- `app/api/**/route.ts`: Route Handlers finos. Padrão: `requireOrigin` + `jsonBody` + schema Zod + `requireCsrf` (em `src/lib/security.ts`), autorização por `requireApiAdmin` (`src/modules/authentication/context.ts`), erros por `failure` (`src/lib/http.ts`). Toda lógica vai para `src/modules/<domínio>/service.ts`.
- `src/modules/`: serviços de domínio (editorial, courses, imports, duplicates, alerts, reports, privacy, public-account, authentication, audit). Prisma só é acessado aqui e em `scripts/`, via `src/lib/database.ts`.
- `app/[[...path]]/page.tsx`: rota pega-tudo das páginas públicas. Renderiza HTML com os renderizadores legados de `public/js/*.js` (herança do protótipo estático), que recebem DTOs já escapados e não consultam o banco. Páginas `app/admin/**` e `app/conta/**` são React.
- `src/connectors/`: importação. `fixtures/` para demonstração, `real/evg-catalog.ts` para o CSV oficial da EV.G via CLI (`npm run import:source -- --source=… [--dry-run]`). Coleta remota desabilitada. Em produção, a importação por arquivo exige `--confirm-production-import` e uma simulação prévia do mesmo arquivo e lote nas últimas 24 horas (ADR 0004, emenda de 30/11).
- `middleware.ts`: CSP com nonce, cabeçalhos de segurança, `noindex` fora de produção e em `/admin`, e refresh da sessão Supabase quando as variáveis `NEXT_PUBLIC_SUPABASE_*` existem.

### Modelo editorial
`Course` guarda o rascunho atual; o catálogo público lê apenas `Course.publishedData`. Importações e edições nunca alteram o publicado: tudo passa por revisão, aprovação e publicação com justificativa, registrado em `CourseChange` e `AuditEvent`. O campo de versão faz concorrência otimista. Papéis: OPERATOR edita e trata relatos; EDITOR também aprova, publica, arquiva e trata duplicatas; ADMIN também gerencia fontes e usuários.

### Identidades
Duas identidades independentes, mesmo que com o mesmo e-mail:
- Equipe: cookie `cp_session`, Argon2id, sessões opacas em `Session`.
- Contas públicas: cookie `cp_public_session` (`PublicAccount*`), login por senha legado ou Supabase Auth (link por e-mail ou OTP por SMS, callback em `/auth/callback`). Uma sessão pública nunca abre `/admin` nem `/api/admin/*`.

Tokens e sessões são guardados só como SHA-256. Detalhes em `docs/decisions/0002-authentication.md` e `docs/decisions/0006-contas-publicas.md`.

## Banco e migrations
- Migrations em `prisma/migrations/`, SQL escrito à mão quando há RLS, `REVOKE` ou CHECKs. Em produção (Supabase) todas as tabelas têm RLS habilitada sem políticas e sem grants para `anon`/`authenticated`: o acesso é só pelo backend via Prisma. As migrations `202611290001`, `202611290002` e `202611300002` executam `ENABLE ROW LEVEL SECURITY` e `REVOKE ALL` (de `PUBLIC`, `anon`, `authenticated` e `service_role`) nas 17 tabelas de aplicação; só `_prisma_migrations`, que é do Prisma, depende do Supabase. Isso importa porque o Supabase concede todas as permissões a esses papéis em tabelas novas e a permissão de truncar ignora RLS. Toda tabela nova precisa do mesmo bloco de RLS e `REVOKE` na própria migration: `tests/rls.integration.test.ts` falha se faltar o RLS.
- O banco de produção está em transição do projeto Supabase Toolsfy-CP para o Neon (ADR 0014); confira para onde `DATABASE_URL` aponta antes de operar. No Neon, `DATABASE_URL` usa o endereço com `-pooler` e `DIRECT_URL`, o direto. Migrations não rodam no deploy da Vercel; são aplicadas manualmente com `npm run db:migrate` e `DIRECT_URL`.
- O histórico `_prisma_migrations` de produção pode divergir do repositório quando algo foi aplicado pelo Supabase. Confira `npx prisma migrate status` antes de qualquer `migrate deploy` e reconcilie com `prisma migrate resolve --applied`. Só sem `DIRECT_URL` e com autorização expressa se aceita um INSERT em `_prisma_migrations`, e então: validar antes em banco local (`migrate status` de pendente para "up to date"), usar o `sha256` do arquivo como checksum e proteger o INSERT com a contagem esperada (precedente de 30/11 no ADR 0006).

## Testes E2E
O layout administrativo e vários formulários renderizam mais de um `role="status"`, e `/conta/login/` tem dois formulários com campo "E-mail". Escope seletores (`.filter({ hasText })`, ou o `form` que contém o campo) para evitar violações do modo estrito do Playwright.

## Documentação
Decisões em `docs/decisions/` (ADRs), operação em `docs/operations/`, privacidade/LGPD em `docs/privacy/`. `docs/audit/mvp-validation.md` registra cada validação em seção datada; acrescente uma nova seção em vez de reescrever as antigas.
