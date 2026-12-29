# Validação do MVP · 27 de novembro de 2026

O projeto saiu da exportação estática para Next.js com banco persistente. As rotas públicas, componentes, fontes, ilustrações, tokens e capturas anteriores foram preservados. Os indicadores da página inicial agora refletem os cursos publicados no banco.

A validação mais recente, com contas públicas, Supabase Auth e privacidade, está em [Revalidação local · 30 de novembro de 2026](#revalidação-local--30-de-novembro-de-2026). As tabelas e contagens das seções de 27 de novembro são registro histórico.

A auditoria de partida está em [baseline.md](baseline.md). O desenvolvimento foi mantido na branch local `feature/mvp-editorial`. A versão hospedada do protótipo continua separada do MVP.

| Verificação | Resultado | Evidência |
|---|---|---|
| Instalação | Passou | `npm ci`, Node 24.22.3, npm 11.19.1 |
| Prisma Client | Passou | `npm run db:generate` |
| Migration | Passou | `npm run db:migrate` em PostgreSQL 16.16 vazio, três migrations |
| Seed | Passou | `npm run db:seed`, 24 criados. Reexecução idempotente na integração. |
| Lint | Passou | `npm run lint` com a configuração existente |
| Typecheck | Passou | `npm run typecheck` |
| Testes | Passaram | 3 de dados, 10 de domínio, 11 entradas na suite de integração, incluindo subtestes |
| Bootstrap | Passou | `npm run create-admin -- --role=EDITOR`, senha via stdin e login verificado no E2E |
| E2E | Passou | 19 testes em Chromium com Next.js em modo de produção e APP_ENV=test |
| Build | Passou | `npm run build` |
| Conector fixture | Passou | Importação pelo painel e integração com criação, repetição, mudança crítica, dry-run, falha parcial e trava por fonte |
| Conector real | Desabilitado | A URL de exportação EV.G devolveu HTML. Contrato do CSV e permissão de coleta não confirmados. |
| Dependências | Passou | `npm audit --audit-level=high`, 0 vulnerabilidades reportadas no momento da execução |
| Busca de segredos | Passou | `npm run security:scan`, varredura básica dos arquivos versionáveis |
| Docker Compose | Não executado | Docker indisponível no executor. PostgreSQL usado diretamente. |
| GitHub Actions remoto | Não executado | Workflow incluído no código. Equivalente local `npm run ci:validate` executado. |

Os avisos conhecidos foram o ESLint 9.39.5 descontinuado no registry, a ausência do plugin de ESLint do Next e o aviso de configuração de proxy do executor. Nenhum bloqueou a execução. O lint existente é limitado e a varredura por assinaturas não comprova ausência de todo tipo de segredo.

## Fluxos comprovados

- Catálogo com busca, filtros, paginação e detalhes vindos do banco. Curso por sorteio aparece com rótulo distinto. Encerrados e suspensos ficam fora do catálogo padrão. Favoritos persistem no navegador.
- Operador impedido de aprovar. Editor com login real edita, aprova, publica e consulta o histórico. Mutações verificam sessão, papel, origem e CSRF. Edições posteriores e mudanças críticas mantêm o snapshot público até decisão editorial. Versão otimista impede sobrescrita concorrente.
- Importação de fixtures lê exemplos autorizados, registra execução e origem, normaliza e cria candidatos a duplicata sem mesclagem. Simulação não grava cursos ou originais. O painel mostra as contagens.
- Relato anônimo persiste e tem resolução identificada. Alerta demonstrativo valida consentimento, preserva cadastro repetido, confirma e cancela com tokens de uso único e grava mensagens em uma caixa privada local.
- Layout público sem rolagem horizontal indevida nas larguras 320, 375, 768, 1024, 1280 e 1440 px. Testes de teclado, cores forçadas, movimento reduzido e zoom de 200%. Axe sem violações nas rotas cobertas. Testes administrativos a 320 px.
- 24 capturas em `screenshots/mvp/`. Dezoito mostram as seis telas públicas em três tamanhos. Seis mostram o painel e suas listas a 320 px.

## Módulos e dados

O esquema mantém Institution, Course, Source, RawSourceRecord, ImportRun, CourseChange, DuplicateCandidate, AdministrativeUser, Alert, UserReport e AuditEvent. Session e RateLimit apoiam a camada de segurança. As migrations adicionais criam a limitação persistente, índices para snapshots/listas e chaves estrangeiras para relatos, duplicatas e histórico de importação.

A camada de servidor usa `src/modules/`, conectores em `src/connectors/` e Route Handlers em `app/api/`. Fronteiras, dados e revisão estão descritos em [architecture/](../architecture/overview.md). A sessão local preserva o modelo da fundação e é a divergência principal da preferência por Auth.js. Veja o [ADR](../decisions/0002-authentication.md). A instalação, variáveis, comandos e bootstrap estão no [README](../../README.md).

## Pendências de homologação e produção

| Item | Dependência e forma de concluir |
|---|---|
| Primeira fonte real | Confirmar exportação, formato, licença e frequência. Completar `src/connectors/real/adapter.ts` e rodar com revisão de origem em homologação. |
| Runner remoto e implantação | Executar `.github/workflows/validate.yml` em GitHub e preparar ambiente Node com PostgreSQL separado, HTTPS e acesso protegido. Rodar o Compose no ambiente de destino. |
| Operação | Exercitar os runbooks de backup, restauração e incidente e definir retenção de dados. Agendamento de fontes ainda é manual. |
| Acessibilidade e privacidade | Completar teste com leitor de tela e revisão jurídica de `docs/privacy/`, páginas provisórias e processos de exclusão. |
| Identidade e comunicação | Avaliar autenticação corporativa e MFA. Alertas reais, resumos agendados e observabilidade externa continuam fora da operação desta revisão. |

## Continuação da homologação · 27 de novembro de 2026

- `npm run ci:validate` passou novamente com banco PostgreSQL 16.16 vazio, 19 testes E2E e zero vulnerabilidades reportadas pelo npm audit. Busca no GitHub conectado não localizou um repositório do projeto pelo nome. O remoto atual é do protótipo Sites.
- `npm run db:rehearse-restore` restaurou 14 tabelas, 3 migrations e 25 cursos de teste. A comparação encontrou as mesmas linhas e impressões digitais em cada tabela. Veja [o comando e os limites](../operations/backup-restore.md).
- A execução local em modo staging passou em sete verificações de aplicação, incluindo cookies seguros e bloqueio de origem incorreta. Veja [o roteiro de homologação](../operations/staging.md).
- A EV.G continua sem coleta habilitada. Consulte as [evidências de disponibilidade](../connectors/first-real-source.md).
- A [triagem de privacidade](../privacy/retention-policy.md), o [roteiro de leitores de tela](../operations/accessibility-manual.md) e o [piloto Entra/MFA](../decisions/0005-entra-pilot.md) estão documentados para revisão e execução nos ambientes apropriados.


## Importação oficial EV.G por arquivo · 27 de novembro de 2026

- Em navegação pública, o catálogo da EV.G forneceu uma URL de exportação oficial. A consulta única baixou 1.048 registros. A importação usa a migration `202611270004_evg_manual_source` e recebe o arquivo explicitamente por CLI. A rotina web e a coleta remota continuam desabilitadas.
- Em PostgreSQL 16.16 isolado com `APP_ENV=staging`, a simulação e a importação de um lote de 20 concluíram. O banco confirmou 20 cursos em revisão, 20 originais e nenhuma publicação. O mesmo lote reimportado teve 20 sem alterações. A origem e os comandos estão na [documentação da EV.G](../connectors/first-real-source.md).
- `npm run staging:check` reproduziu as sete verificações locais do modo staging. `npm run maintenance:retention-preview` executou em modo de leitura e retornou só contagens.
- O CI local passou com 19 testes E2E, 12 de domínio e zero vulnerabilidades reportadas. A restauração repetida conferiu 14 tabelas com 4 migrations. O teste com o CSV verdadeiro detectou aspas literais em campos não delimitados. Após ajustar o parser, lint, typecheck, os 12 testes de domínio e a importação real em homologação local passaram.

A ativação do coletor remoto depende de autorização e frequência documentadas. A primeira publicação real depende de evidência editorial suficiente e de ambiente remoto de homologação. A revisão com leitores de tela e o piloto corporativo permanecem pendentes.


## Revisão editorial completa da EV.G · 27 de novembro de 2026

- A oferta EV.G 664 foi conferida em sua página oficial e ensaiada em homologação local. O sistema bloqueou a aprovação incompleta, preservou a oferta invisível durante a aprovação, expôs somente após publicar e devolveu 404 após arquivar. O histórico manteve cinco eventos. Veja a [evidência e o procedimento editorial](../connectors/first-real-source.md).
- Rascunhos parciais mantêm os campos pendentes. O painel lista as condições de publicação e identifica a operação da EV.G como importação manual. O administrador pode pausar e reativar a importação por arquivo sem habilitar coleta pela rede.
- O CI local passou com 3 testes de dados, 12 de domínio, 12 resultados de integração e 20 testes Playwright. O teste de retenção confirmou a triagem por contagens sem alterar registros. A restauração conferiu 14 tabelas, quatro migrations e 26 cursos sintéticos. O lint, typecheck, build e auditoria das dependências passaram.
- O workflow fixa por SHA as três ações GitHub v4. Foi validada a configuração local. A execução do workflow no GitHub, a infraestrutura remota, a política institucional de dados e os testes manuais com tecnologias assistivas seguem pendentes.


## Revalidação local · 30 de novembro de 2026

Cobre o estado após os lotes de contas públicas, Supabase Auth, administração de contas e pedidos de privacidade (commit `ea9aa3d` mais a correção de seletores de teste do PR [#3](https://github.com/klivfy/Cursos-Publicos/pull/3)).

| Verificação | Resultado | Evidência |
|---|---|---|
| Instalação | Passou | `npm ci`, 234 pacotes |
| Dependências | Passou | `npm audit --audit-level=high`, 0 vulnerabilidades |
| Busca de segredos | Passou | `npm run security:scan` |
| Migrations | Passaram | Nove migrations em PostgreSQL 16 vazio e descartável |
| Lint e typecheck | Passaram | `npm run lint`, `npm run typecheck` |
| Dados | Passaram | 4 de 4 |
| Domínio | Passaram | 12 de 12 |
| Integração | Passaram | 15 de 15 |
| Build | Passou | `npm run build` com `APP_ENV=test` |
| E2E | Passaram | 28 de 28 em Chromium |
| `ci:validate` | Passou | Saída 0 |

Ambiente: Node 22.23.5 e npm 10.9.9, enquanto o projeto exige Node 24 (`engines`). A execução não substitui uma validação em Node 24. O PostgreSQL local foi usado no lugar do Docker Compose, com um banco `_test` descartável.

### Correção encontrada

A primeira execução teve 26 de 28 E2E. As duas falhas eram seletores ambíguos no modo estrito do Playwright, sem defeito de produto:

- `/conta/login/` ganhou o formulário Supabase, com campos "E-mail" homônimos. O login do teste passou a escopar o formulário que contém o campo "Senha".
- O layout administrativo e o formulário de privacidade renderizam, cada um, um elemento `role="status"`. As asserções passaram a filtrar o status por texto. O estado "Processando…" termina, e o fluxo completo de localizar e excluir um alerta passa.

### Não executado nesta revalidação

| Item | Situação |
|---|---|
| Workflow `validate.yml` no GitHub | Executado nos PRs #3 a #9, todos verdes no GitHub Actions |
| Node 24 | Coberto pelo CI remoto, que usa Node 24. A execução local desta revalidação foi em Node 22 |
| Ensaio de restauração | Executado em 30/11 com as nove migrations: 18 tabelas, 25 cursos e uma linha em cada tabela de conta pública, conteúdo idêntico no destino. O RLS foi preservado (4 de 18 na origem e no destino). Veja [o resultado e os limites](../operations/backup-restore.md). |
| Docker Compose | Não executado |
| Reconciliação de `_prisma_migrations` | Concluída em 30/11 por INSERT das três linhas, validado antes em banco local (`migrate status` de 3 pendentes para "up to date"). Produção tinha nove linhas e passou a dez com a migration `202611300002` (RLS e retirada das permissões da API nas 13 tabelas de aplicação, aplicada em 30/11, 294 permissões para 0). Veja o [ADR 0006](../decisions/0006-contas-publicas.md). |
| Entrega real de e-mail e SMS | Depende de SMTP e provedor de SMS configurados no Supabase |

## Importação da EV.G em produção · 01/12/2026

Pedido do responsável: importar todas as ofertas abertas da EV.G para produção, só para a fila de revisão.

Resultado em produção (Toolsfy-CP):
- 1.031 cursos `IN_REVIEW` da fonte `evg-catalog-file`, cada um com `RawSourceRecord` e `CourseChange`.
- 42 `ImportRun`, ou seja 21 lotes de até 50, cada um com simulação e gravação, mais 42 `AuditEvent`.
- Um `DuplicateCandidate` pendente: IDs 318 e 627, "Inteligência Emocional".
- Publicados continuam 1. O catálogo público não mudou e todas as 18 tabelas seguem com RLS.

Exceção de procedimento:
- Esta sessão não tinha `DATABASE_URL` de produção nem acesso TCP ao Postgres. Por isso a CLI oficial (`import:source` com `--confirm-production-import`) rodou em `APP_ENV=production` contra uma réplica local com os mesmos IDs de instituição, fonte, administrador e curso existente.
- As linhas resultantes foram aplicadas em produção por SQL (MCP do Supabase), em blocos idempotentes (`ON CONFLICT`), por uma função temporária num schema privado, removida ao final.
- Antes, o mesmo SQL foi validado num segundo banco local no estado de produção, com impressões digitais idênticas às da réplica.
- Depois, a impressão digital de produção (cursos e registros originais, `f21c17e4…`) bateu com a da réplica.
- Execuções e eventos de auditoria carregam `appliedVia: replica-local+sql-mcp`. Os IDs das linhas aplicadas são novos UUIDs; os horários são os da aplicação.

Com autorização expressa do responsável, o único usuário administrativo, `EDITOR` (Curadoria), foi promovido a `ADMIN`, porque a importação exige administrador ativo e não havia nenhum. Há `AuditEvent` `USER_UPDATED` para isso.

## 29/12/2026: busca e acesso ao catálogo

Correções:

- Parâmetros desconhecidos ou inválidos no endereço do catálogo são ignorados. Antes, causavam erro.
- Uma página além da última mostra a última página.
- A busca procura cada palavra separadamente, ignora artigos, preposições e "curso" e inclui o resumo.
- A ficha sem inscrição aberta oferece o botão "Conferir no site da instituição".
- O catálogo não é mais redesenhado no navegador depois de carregado, o que preserva o texto digitado, os filtros marcados e o foco.

Testes alterados de propósito: a integração exigia erro para parâmetro desconhecido ou página negativa e agora exige que sejam ignorados. O E2E de erro e nova tentativa passou de `/cursos/` para `/favoritos/`, porque o catálogo deixou de depender da API.

Validação local em Node 24: lint, tipos, build, 7 testes de dados, 60 de domínio e integração, 41 de navegador, smoke e varredura de segredos passaram.

## 29/12/2026: ordem, filtros e textos da interface pública

Mudanças:

- A ordem padrão do catálogo mostra primeiro os cursos com inscrição aberta, em fluxo contínuo ou nas últimas 48 horas. A opção passou de "Relevância" para "Inscrições abertas primeiro".
- Cada opção de filtro mostra quantos cursos tem, contados sobre o catálogo inteiro. Opção sem cursos fica desativada.
- Os links "Alertas" só aparecem quando os alertas estão disponíveis.
- A página não encontrada deixou de falar em protótipo com dados demonstrativos.
- A página inicial trocou a frase de apresentação, a ficha sem escolaridade mínima diz isso por extenso e a seção de cursos relacionados some quando vazia.
- "Lista de espera" e "Suspenso" deixaram de usar a cor de inscrição aberta.
- Relatório, busca e prévia das operações em massa deixaram de falhar quando o mesmo editor faz login ao mesmo tempo. O erro apareceu no CI e tem teste de integração próprio.

A frase "Versão preliminar para revisão antes do lançamento." dos Termos de Uso foi mantida, porque retirá-la depende de revisão jurídica.

Validação local em Node 24: lint, tipos, build, 11 testes de dados, 60 de domínio e integração, 41 de navegador, smoke e varredura de segredos passaram.

## 29/12/2026: compartilhamento e entrada

Mudanças:

- Entrar, criar conta, recuperar, redefinir e confirmar passaram a ter o cabeçalho e o rodapé do site, uma coluna de até 400 px e erro destacado.
- Cada página pública tem título, descrição, endereço canônico e imagem de prévia próprios. A imagem de cada curso é gerada em `/og/<curso>/`.
- "Apagar todos os favoritos" deixa um aviso com o botão "Desfazer".
- O site ganhou ícone de aba (`favicon.ico` e `icon.svg`).
- A ficha ganhou o botão "Compartilhar", que usa o compartilhamento do aparelho ou copia o link.
- `sitemap.xml` lista as páginas e os cursos publicados, o `robots.txt` de produção aponta para ele e a ficha traz dados estruturados `Course`.

O teste de navegador da conta mudou de propósito: com o cabeçalho, o teclado chega ao formulário pelo atalho "Pular para o conteúdo".

Validação local em Node 24: lint, tipos, build, 12 testes de dados, 61 de domínio e integração, 43 de navegador, smoke e varredura de segredos passaram. A prévia no WhatsApp e o botão de compartilhar em aparelho real não foram testados.

## 29/12/2026: painel editorial

Mudanças:

- A edição de curso mostra forma de ingresso e situação da inscrição em português. Os campos de data usam o horário de Brasília e são convertidos para UTC ao salvar. Antes, o campo era em UTC.
- O cabeçalho do painel alinha o botão "Sair". Abaixo de 900 px, os links e o "Sair" ficam atrás do botão "Menu", que fecha com Esc.
- A tela de duplicatas lista os motivos ou diz "Sem motivo registrado".
- Cursos e auditoria viraram tabelas, que no celular empilham as linhas com o nome de cada coluna. A coluna de bloqueio passou a aparecer mesmo sem filtro, para rascunhos em trabalho.
- O painel abre pela fila de trabalho. Os números do catálogo e o filtro vêm depois.
- A ficha editorial ganhou "Salvar e abrir o próximo" e "Registrar e abrir o próximo". O próximo é outro rascunho na mesma situação, em ordem fixa, sem considerar os filtros de instituição e fonte.

Três testes de navegador mudaram de propósito: o rótulo do campo de verificação, os seletores das duas tabelas e a abertura do menu a 320 px.

Validação local em Node 24: lint, tipos, build, 12 testes de dados, 62 de domínio e integração, 44 de navegador, smoke e varredura de segredos passaram. Leitores de tela e aparelho real não foram testados.

## 29/12/2026: catálogo maior

Mudanças:

- O catálogo mostra 12 cursos por página, com "Anterior", "Próxima" e as páginas vizinhas. Antes eram 6, com um link para cada página.
- O card ficou mais baixo, sobretudo no celular (ilustração menor e modalidade, duração e certificado em uma linha). "Gratuito" saiu do rodapé do card, porque todo o catálogo é gratuito, e a data de verificação ocupa o lugar. A 320 px, o card passou de cerca de 480 para 345 px.
- A ficha reúne escolaridade, avaliação, certificado e local em uma lista, e mostra a situação uma vez só.
- Áreas sem desenho próprio usam uma ilustração neutra (`art/course-6.svg`), em vez da de Tecnologia.
- Nova ordenação "Prazo mais próximo" e novo filtro "Encerra nos próximos 7 dias".
- Cada instituição e cada área têm página própria, em `/instituicoes/<sigla>/` e `/areas/<área>/`, ligadas pela ficha e listadas no `sitemap.xml`.
- Os botões "Salvar nos favoritos" e "Compartilhar" da ficha deixaram de ficar colados.

Um teste de integração mudou de propósito, porque o tamanho da página passou de 6 para 12. As capturas em `screenshots/mvp/` foram refeitas em um banco novo.

Validação local em Node 24: lint, tipos, build, 16 testes de dados, 63 de domínio e integração, 45 de navegador, smoke e varredura de segredos passaram. Leitores de tela e aparelho real não foram testados.
