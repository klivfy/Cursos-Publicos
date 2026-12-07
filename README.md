# Curso Público

MVP local para encontrar cursos gratuitos de instituições públicas e revisar a evidência de ingresso. A interface preserva a identidade do protótipo, com Inter local, verde-petróleo, marfim e ilustrações vetoriais. A aplicação usa Next.js App Router, React, TypeScript, Tailwind CSS, Prisma e PostgreSQL 16. O build gera uma aplicação Node.

Os 24 cursos de exemplo são fictícios. O seed preserva os slugs e importa os cursos para revisão, enquanto o catálogo exibe apenas versões publicadas. Em produção, os registros de demonstração ficam fora das consultas públicas.

## Executar localmente

Instale Node.js 24, npm e Docker Compose. Copie `.env.example` para `.env` e preencha as variáveis antes de iniciar o banco.

| Variável | Valor esperado |
| --- | --- |
| `POSTGRES_PASSWORD` | Senha exclusiva do banco local, definida pelo operador |
| `DATABASE_URL` | URL do PostgreSQL da aplicação. No Supabase/Vercel, use a conexão pooler; localmente, pode usar o PostgreSQL do Compose. Codifique caracteres especiais da senha na URL. |
| `DIRECT_URL` | URL direta do PostgreSQL usada pelo Prisma para migrations. No Supabase, use a conexão direta, preferencialmente IPv6 ou o endpoint indicado pelo projeto. |
| `AUTH_SECRET` | Valor aleatório com pelo menos 32 caracteres, mantido em segredo |
| `APP_BASE_URL` | Origem exata do navegador, por exemplo `http://localhost:3000` |
| `APP_ENV` | `development`, `test`, `staging` ou `production` |
| `ADMIN_BOOTSTRAP_EMAIL` | Endereço para o usuário administrativo inicial e para identificar o operador de importação via CLI |
| `EMAIL_PROVIDER`, `LOCAL_MAIL_DIR` | `demo` e caminho privado para a caixa local |
| `APP_VERSION` | Identificador da revisão para o healthcheck |
| `TRUST_PROXY` | Manter `false` até usar proxy que sobrescreva o cabeçalho encaminhado |
| `CONNECTOR_*`, `EMAIL_FROM`, `SENTRY_DSN` | Reservadas para integrações futuras |

```sh
npm ci
npm run db:start
npm run db:migrate
npm run db:seed
npm run dev
```

`npm ci` gera automaticamente o Prisma Client por meio do hook `postinstall`. Se a instalação de dependências for ignorada com `--ignore-scripts`, execute `npm run db:generate` antes do typecheck, build ou dos testes que usam o banco.

### Vercel + Supabase

Na Vercel, configure `DATABASE_URL` com o **pooler** do Supabase correspondente a cada ambiente. Reserve a conexão do Toolsfy de produção para `Production` e use bancos isolados para Preview e Development. Configure `DIRECT_URL` com a conexão de migrations desse mesmo banco. Nunca coloque essas URLs em arquivos versionados ou em variáveis `NEXT_PUBLIC_*`.

Em `Production`, configure `APP_ENV=production`, `APP_BASE_URL=https://cp.toolsfy.com.br` e `APP_VERSION` com o identificador da revisão. Faça um novo deploy após alterar essas variáveis.

Para uma próxima migration, confira o histórico e aplique as mudanças a partir de um ambiente seguro com acesso ao banco:

```sh
npx prisma migrate status
npm run db:migrate
```

As dez migrations do repositório estão registradas em `public._prisma_migrations` do Toolsfy, após conferência do esquema e dos checksums. A décima (`202611300002`, RLS e retirada das permissões da API nas 13 tabelas de aplicação) foi aplicada em 30/11/2026 (veja o [ADR 0006](docs/decisions/0006-contas-publicas.md)). As três de contas públicas e Supabase Auth (`202611290001`, `202611290002` e `202611300001`) foram aplicadas pelo serviço Supabase e registradas em 30/11/2026 por INSERT validado em banco local, equivalente a `prisma migrate resolve --applied` (veja o [ADR 0006](docs/decisions/0006-contas-publicas.md)). O `prisma migrate deploy` não tem migrations pendentes. O histórico do Supabase também registra a restrição de execução de `rls_auto_enable` para os perfis de cliente. O Curso Público acessa as tabelas no servidor via Prisma e mantém RLS habilitado sem políticas para acesso direto de clientes.

O deploy da Vercel deve executar apenas o build da aplicação. Migrations não devem rodar automaticamente em cada função ou em cada request. Após o primeiro deploy, valide `/api/health/`, autenticação, consultas públicas e operações administrativas no ambiente Preview antes de promover para Production.

Abra [localhost:3000](http://localhost:3000). O catálogo começa vazio até a primeira publicação. O PostgreSQL fica disponível apenas em loopback no Compose. `npm run db:stop` mantém o volume. `npm run db:studio` abre a ferramenta local do Prisma. O reset apaga todos os dados e exige a opção `--confirm-local-data-loss` em banco local de desenvolvimento ou teste.

Para o administrador inicial, forneça uma senha exclusiva de 14 a 128 caracteres pelo stdin. Exemplo sem eco e sem senha na linha de comando:

```bash
read -rs -p "Senha administrativa: " curso_publico_password
printf '\n'
printf '%s\n' "$curso_publico_password" | npm run create-admin
unset curso_publico_password
```

Para criar um editor ou operador diretamente, use `npm run create-admin -- --role=EDITOR` ou `--role=OPERATOR`, com outro endereço e a senha também via stdin.

Entre em `/admin/login/`, abra a fila de revisão e selecione um curso demonstrativo com URL e evidência. Registre a aprovação, depois a publicação. Cada decisão exige justificativa. Atualize o catálogo para conferir a oferta. Operadores editam e tratam relatos. Editores também aprovam, publicam, arquivam e tratam duplicatas. Administradores também gerenciam fontes e usuários. A autenticação inicial usa Argon2id e sessões opacas no PostgreSQL.

## Fluxos e caminhos

| Caminho | Função |
| --- | --- |
| `/`, `/cursos/`, `/cursos/[slug]/` | Busca, filtros, paginação, detalhes, evidência de ingresso e relato |
| `/favoritos/`, `/alertas/` | Favoritos no navegador e preferências de alerta persistidas |
| `/como-funciona/`, `/para-instituicoes/` | Critérios editoriais e colaboração institucional |
| `/privacidade/`, `/termos/`, `/acessibilidade/`, `/design-system/` | Aviso de privacidade, textos informativos, componentes e estados da interface |
| `/admin/`, `/admin/cursos/`, `/admin/cursos/[id]/` | Painel, fila, rascunho, comparação, original e histórico |
| `/admin/fontes/`, `/admin/duplicatas/`, `/admin/relatos/`, `/admin/usuarios/` | Operação e administração sujeitas a papéis |
| `/api/health/` | Estado do banco e versão da aplicação |

As rotas chamam serviços em `src/modules/`. O esquema e as migrations ficam em `prisma/`. `public/js/` e `public/style.css` preservam os componentes, tokens, navegação, foco visível e estilos responsivos. `public/cursos.json` é a fixture do seed e dos conectores locais. Para incluir um exemplo, mantenha um slug único e preencha os campos validados pelo normalizador em `src/connectors/fixtures/demo.ts`. O catálogo público em execução consulta o PostgreSQL.

As coletas usam `src/connectors/`. Execute pelo painel ou com `npm run import:source -- --source=fixture-ifrs --dry-run`. `npm run import:fixtures` executa as fontes demonstrativas ativas. A publicação automática pode ser habilitada para um piloto com dados demonstrativos fora de produção. A EV.G admite lotes de um CSV oficial local, cujo fluxo envia os cursos à revisão editorial. Consulte o [guia dos conectores](docs/connectors/README.md) para ativar e simular o piloto.

Para registrar uma oferta do Centro Paula Souza, abra **Cadastrar rascunho** em `/admin/cursos/`. O painel preserva a observação original e abre o curso para revisão. Consulte as [fichas verificadas da Enap e do CPS](docs/connectors/public-course-review.md).

Alertas confirmam e cancelam por links em arquivos privados da caixa local. Somente hashes dos tokens ficam no banco. Use endereços de teste. A execução local não entrega mensagens externas. O formulário institucional continua demonstrativo.

## Testes, build e operação

```sh
npm run lint
npm run typecheck
npm test
npm run test:domain
npm run build
npm start
```

Para validar a integração e o navegador, use um banco vazio e descartável cujo nome termine em `_test`. Com `APP_ENV=test` e `DATABASE_URL` desse banco no ambiente, instale o Chromium com `npx playwright install chromium` e execute `npm run ci:validate`. O script gera credenciais temporárias, aplica migrations, prepara os exemplos, inicia Next.js e executa as suites. `CHROMIUM_PATH` permite indicar um navegador compatível. `npm run test:integration` e `npm run test:e2e` também estão disponíveis isoladamente.

Os testes verificam teclado, cores forçadas, movimento reduzido, zoom de 200%, axe-core e larguras de 320, 375, 768, 1024, 1280 e 1440 px. As 18 capturas públicas do MVP em 375 × 812, 768 × 1024 e 1440 × 900 ficam em `screenshots/mvp/`, com capturas administrativas adicionais em 320 px.

Para homologação, siga o [roteiro de ambiente](docs/operations/staging.md) com PostgreSQL separado, HTTPS e controle de acesso na borda. `APP_ENV=staging` ativa cookies Secure, indicação de ambiente e bloqueio de indexação. Use `npm run db:migrate` para aplicar migrations versionadas. Consulte a [arquitetura](docs/architecture/overview.md), o [runbook de importação](docs/operations/import-runbook.md), o [backup e restauração](docs/operations/backup-restore.md) e o [checklist de lançamento](docs/operations/release-checklist.md). `npm run maintenance:expire` remove sessões e chaves de limite expiradas mediante execução explícita do operador.

O [estudo de adequação à LGPD](docs/privacy/lgpd-assessment.md) detalha os controles e a configuração do aviso. Alertas de ensaio aceitam apenas endereços terminados em `@example.test`. O recebimento de relatos fica desligado por padrão em produção e requer ativação explícita, controlador, canal e informações públicas de conservação e compartilhamento. O administrador pode localizar relatos pela referência, revisar a fila de retenção e remover mensagem e resolução do banco ativo. O [procedimento de operação dos relatos](docs/operations/report-privacy-runbook.md) descreve os papéis de atendimento e a configuração de produção.

O [roteiro de canais da Klivfy](docs/operations/klivfy-channels.md) explica como efetivar os links de suporte e de contato institucional e verificar o canal do controlador.

O workflow `.github/workflows/validate.yml` verifica instalação, migrations, suites, build e dependências em PRs. Os resultados da execução local estão no [relatório de validação](docs/audit/mvp-validation.md). A hospedagem precisa de Node e PostgreSQL. O antigo manifesto estático pertence ao protótipo.

Antes de produção, faltam homologação com fonte real autorizada, execução remota do CI, revisão jurídica, teste manual com leitor de tela e ensaio operacional de backup/restauração no ambiente de destino. O ensaio local já foi executado e pode ser repetido com `npm run db:rehearse-restore`. O [executor de coletas agendadas](docs/operations/collection-schedule.md) pode ser homologado com fontes demonstrativas. A ativação com dados reais depende de um conector autorizado e do disparo configurado no ambiente de destino.
