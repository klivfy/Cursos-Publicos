# Estudo e plano de evolução: publicação, administração e perfil

Data: 01/12/2026. Escopo: estudo do código e das condições observadas em produção; autorização do proprietário para publicar o catálogo atual. Este documento propõe implementação futura e não indica funcionalidades já entregues.

## 1. Evidências e resultado da autorização de publicação

- Revisão local: commit `3e2bfac`; produção `/api/health/` responde 200, versão `3e2bfac`, ambiente `production`, banco `ok`.
- Banco Toolsfy-CP: 1.032 cursos reais em duas instituições. CPS: um publicado, gratuito e com snapshot. EV.G/Enap: 1.031 em `IN_REVIEW`, sem snapshot.
- Nos 1.031 pendentes: zero com gratuidade confirmada, URL oficial específica preenchida, modalidade definida, ingresso elegível confirmado, certificado confirmado, evidência textual ou data de verificação. O CSV importado não fornece esses atributos. Os zeros representam ausência de confirmação, não prova de que as ofertas sejam pagas ou sem certificado.
- A API pública retorna `total=1`, coerente com o banco; a ausência dos demais cursos decorre da revisão incompleta, não de um deploy vazio.
- Existe uma possível duplicata pendente. O registro operacional identifica o par EV.G 318/627; é necessário comparar as ofertas antes de decidir, sem exclusão automática.
- Há 42 execuções de importação e nenhuma conta em `PublicAccount`. Isso não mede a quantidade de usuários de `auth.users` nem demonstra inexistência de tentativas de acesso.
- Os dados originais identificam 1.025 certificados pela Enap e seis pelo TCU; todos os 1.031 cursos estão vinculados à mesma instituição do catálogo EV.G. Certificador, instituição ofertante e plataforma de origem devem ser conceitos distintos. Não transferir os seis cursos automaticamente de instituição.
- Verificação do Supabase: nenhuma ocorrência no limiar `warning` ou superior; verificações de segurança, desempenho e saúde completas. Esse resultado não substitui avaliação da lógica da aplicação.
- A página `/conta/cadastro/` retorna HTTP 200 exibindo cadastro indisponível. Metadados das variáveis do Vercel não incluem `ACCOUNT_EMAIL_PROVIDER`, `SMTP_*` ou `EMAIL_FROM`; valores secretos não foram consultados. Login por link/SMS usa configuração própria do Supabase, cuja entrega não foi exercitada neste estudo.

**Resultado:** a autorização de publicação está registrada neste plano, mas existem **zero novas ofertas aptas** pelas regras atuais. Nenhuma nova publicação foi aplicada. A autorização editorial não comprova os atributos factuais ausentes. A aprovação recebida cobre os registros atuais; não constitui uma regra de publicação automática de futuras importações.

## 2. Estado técnico e achados priorizados

### Críticos

1. **Qualidade bloqueia a expansão:** preencher os campos por evidência verificável e executar o mesmo validador usado pelo catálogo. O objetivo original de ofertas gratuitas com certificado exige decidir explicitamente se o certificado também é obrigatório: `publicationErrors()` hoje não exige `certificate=true` nem distingue certificado gratuito de certificado pago.
2. **Jornada de identidade fragmentada:** existem senha pública própria, link/SMS Supabase e identidade administrativa própria. Uma conta criada por link pode não ter senha local; a opção de recuperação local depende de outro provedor de e-mail. A experiência deve indicar métodos disponíveis e evitar promessas de recuperação que o ambiente não suporta.
3. **Operação administrativa depende de intervenção técnica para recuperação:** falta fluxo de recuperação/troca de senha administrativa no painel. Implementar prova de titularidade, tokens de uso único, expiração, auditoria e revogação; jamais exibir senha existente. Corrigir a janela entre validação de senha e emissão de sessão administrativa com nova conferência transacional de atividade/hash, já existente no login público.

### Altos

4. **Autorização em massa ausente:** listagem sem seleção, filtro institucional, totais por filtro ou prévia de elegibilidade. Reaproveitar `transition()` e a regra de publicação, evitando um segundo caminho por SQL.
5. **Execuções longas e repetidas:** não processar 1.031 publicações numa requisição síncrona. Usar job persistente, lotes pequenos, idempotência, retomada e comparação de versões por item.
6. **Instituição é uma dimensão ambígua:** separar ofertante, certificador e plataforma; inicialmente preservar vínculos existentes e exibir claramente a dimensão selecionada.
7. **Duplicatas não mudam publicação:** `resolveDuplicate()` registra decisão; não mescla nem retira cursos. Definir decisão editorial explícita e os efeitos sobre visibilidade/favoritos.
8. **Autorização e auditoria precisam acompanhar jobs:** checar papel e atividade antes de cada segmento executado; revogação deve interromper segmentos futuros. Não autorizar por metadados editáveis do usuário.
9. **Acessibilidade operacional:** formular seleção em massa, confirmação e progresso com teclado, nomes acessíveis, foco previsível e resultados por item. O manual documenta avaliação com leitores reais pendente; a validação manual anterior informada pelo proprietário não comprova fluxos novos.

### Médios

10. Painel com indicadores básicos, histórico técnico em JSON, rótulos de enum em inglês em diversas telas e ausência de visão por instituição, responsável ou motivo de bloqueio.
11. Fontes novas são cadastradas desativadas; habilitação de revisão manual está limitada a fontes conhecidas no código. Um CRUD visual isolado não completa a expansão para novas instituições.
12. `/conta/` mostra identificação, saída e link de favoritos; faltam edição de nome, preferências, gestão de sessões e atendimento de privacidade da conta pública.
13. O middleware Supabase abrange também rotas públicas e administrativas. Medir custo/indisponibilidade antes de restringir sua execução; separar falha de Auth de indisponibilidade do catálogo.
14. O catálogo usa snapshots JSONB e renderizadores públicos legados; o núcleo administrativo usa React. Evoluir gradualmente com contratos de DTO e medição de consultas antes de adicionar índices ou cache.
15. A integração contínua atual roda por PR e despacho manual. Confirmar proteção da branch, checks obrigatórios, homologação, migrations e rollback antes de automatizar promoção.

## 3. Publicação e autorização em massa por instituição

### Experiência proposta

1. Abrir **Cursos → Instituição** e escolher ofertante ou plataforma, com fonte e situação editorial como filtros adicionais.
2. Ver contagens de selecionados, aptos, bloqueados, duplicatas e já publicados. Distinguir seleção da página de seleção de todos os resultados.
3. Executar **Simular revisão/aprovação/publicação**. A prévia lista erros por curso, alterações em relação à publicação e o conjunto exato de IDs/versões que será afetado.
4. Aplicar **Aprovar aptos** e depois **Publicar aprovados**. Uma ação guiada combinada pode executar as duas transições, preservando eventos distintos. É necessário escolher e registrar se o lote continua nos itens válidos ou para no primeiro erro.
5. Confirmar instituição, total, ação e justificativa. A autorização vale para esse conjunto congelado; registros importados posteriormente ficam fora.
6. Acompanhar progresso, falhas, conflitos e resultado parcial. Repetir execução não duplica eventos nem republica itens concluídos.
7. Exportar o resultado autorizado em CSV/JSON, com proteção contra fórmulas em CSV. O relatório informa itens publicados, ignorados, bloqueados e alterações concorrentes.

### Contratos e persistência

- Propor `EditorialBatch` e `EditorialBatchItem`: ação, filtros de origem, solicitante, confirmação, justificativa, estado, datas, snapshot da seleção, versão esperada, tentativas e erro por item. Acrescentar `ReviewEvidence` para URL, atributo sustentado, trecho, data e escopo.
- APIs propostas: `POST /api/admin/batches/preview`, `POST /api/admin/batches`, `GET /api/admin/batches/:id`, `POST /api/admin/batches/:id/cancel`. O commit referencia a prévia armazenada, com validade curta; não aceita um filtro reinterpretado livremente após a confirmação.
- `Origin`, CSRF, schema estrito, limites de uso e autorização no servidor em todas as mutações. `EDITOR` e `ADMIN` mantêm permissões editoriais; novas permissões institucionais exigem política própria se houver delegação.
- Começar com segmentos de até 25 itens, ajustados por medição; tamanho não é garantia de desempenho. Cada item é transacional; um job completo não segura uma transação sobre todo o catálogo.
- Refatorar a transição para aceitar cliente transacional e compartilhar preparação de snapshot, histórico, auditoria e concorrência. A regra continuará única para ação individual e em massa.
- Uma chave única por job/item/ação impede duplicidade. Usar claim atômico com lease, retry com limite e retomada após interrupção. O cancelamento não desfaz itens já publicados.
- Selecionar executor conforme infraestrutura já contratada: primeiro worker/runner autenticado com fila persistente PostgreSQL; considerar scheduler ou serviço durável após validar plano, timeout e custos. Não depender de memória da função nem de uma aba aberta.
- Tabelas novas seguem o acesso atual: backend via Prisma, RLS e revogações na migration; não conceder acesso direto ao navegador para contornar falhas.
- Reversão restaura o snapshot anterior por ação compensatória auditada e só quando a versão atual ainda corresponde ao resultado do job. Um rollback de código não reverte alterações no banco.

### Enriquecimento dos cursos e autorização já recebida

- O CSV gera candidatos, títulos, carga horária e referências. Para os demais atributos, confirmar oferta específica e a aplicabilidade de eventual política institucional.
- Uma política institucional pode sustentar um atributo comum somente quando a fonte documenta o escopo e suas exceções. Não herdar gratuidade/certificado apenas por pertencer à EV.G.
- Registrar gratuidade do curso separada de custo de emissão do certificado. Distinguir seleção para ingresso de avaliação para conclusão.
- Preservar a data efetiva da conferência: não carimbar os 1.031 itens com a data de execução sem revisão correspondente.
- Manter a coleta automatizada desligada enquanto não houver integração e condições de uso verificadas; processar arquivos e revisões documentadas pelo fluxo disponível.
- Começar pela duplicata e um conjunto pequeno com diferentes certificadores. Após validação, avançar em conjuntos de até 50 ofertas por ciclo de revisão. A publicação de todo o catálogo é uma meta de múltiplos ciclos; não uma entrega segura numa única interação.

## 4. Modernização funcional do painel

**Núcleo operacional:** dashboard por instituição e fonte; indicadores coerentes com a consulta pública; filas com filtros salvos; motivos de impedimento e prioridade; busca por título/ID/URL; paginação com total e ordenação estável; seleção entre páginas; atribuição de responsável; prazos de revisão; detalhes com comparação legível; anexação de evidências; ações disponíveis conforme papel e estado.

**Gestão institucional:** diretório de instituições com identificadores estáveis, domínios oficiais, ofertantes, certificadores e fontes vinculadas. Separar cadastro, validação de domínio, autorização de coleta e publicação; registrar alterações. Ajustar o cadastro manual hoje restrito ao CPS por contratos de fonte validados.

**Confiabilidade:** central de jobs/importações com resultado por item, retomada, cancelamento e histórico; trilha pesquisável de auditoria; revisão de duplicatas; monitor de links sem acesso arbitrário a hosts internos; alertas sobre fontes e dados envelhecidos; recuperação de falhas com identificador de suporte. Datas de validade devem vir da evidência, com prazo de rechecagem definido por fonte.

**Equipe e suporte:** convite, recuperação, troca de credenciais, sessões e revogação; política de MFA. Se o login administrativo passar a Supabase, vincular por identificador do provedor e autorização em `AdministrativeUser`, com piloto e fallback controlado. Não abrir o painel porque um e-mail público coincida nem copiar papel de `user_metadata`. Gestão de contas públicas deve usar permissões próprias e expor o mínimo necessário, sem impersonação por padrão.

**Acessibilidade e interface:** tema claro, terminologia em português, componentes de formulário compartilhados, resumo de erros com links para campos, foco após operações, confirmação com alvos explícitos, tabela semântica com alternativa adequada ao celular, feedback que não dependa de cor, suporte a zoom/refluxo, colagem e gerenciadores de senhas. Não introduzir gráficos sem equivalente textual.

**Adiar até o núcleo estar estável:** recomendações por IA, gamificação, analytics de comportamento individual e editor visual complexo. Assistência de IA pode sugerir classificação, resumos e inconsistências com referência; não deve confirmar fatos ou publicar autonomamente.

## 5. Perfil do usuário comum

### MVP proposto

- `/conta/` como resumo privado e `/conta/perfil/` para nome de exibição opcional, canais verificados e preferências opcionais de área/modalidade. Cadastro não solicita CPF, nascimento, endereço completo ou telefone obrigatório.
- `/conta/seguranca/` mostra métodos disponíveis, instruções específicas de recuperação, encerramento das sessões da aplicação e solicitação de troca de canais com nova verificação.
- Favoritos existentes permanecem vinculados ao ID interno. Alertas por e-mail exigem consentimento separado, nunca derivado automaticamente do cadastro ou das preferências.
- `/conta/privacidade/` permite solicitar exportação e exclusão, com confirmação de titularidade, resultado rastreável e indicação dos dados legalmente retidos. Não criar perfil público indexável.
- Estados explícitos de carregamento, indisponibilidade, ausência de dados e sessão expirada. Identificadores de conta vêm da sessão validada no servidor, nunca de um `accountId` confiado ao cliente.

### Identidade e modelo de dados

Preferir Supabase Auth como autoridade futura das credenciais públicas, mantendo `PublicAccount` para dados de domínio e favoritos. Antes da migração, inventariar usuários legados e vínculos em `auth.users`; zero em `PublicAccount` não elimina essa verificação. Não migrar hashes ou associar contas por e-mail sem fluxo de prova e conciliação. Métodos sociais só aparecem após configuração e teste de cada provedor.

Manter `displayName` no modelo atual; acrescentar preferências com esquema/limites claros e registro versionado de consentimento quando necessário. Atualizações usam allowlist, CSRF, conferência de sessão e transação. Operações sensíveis exigem autenticação recente e não alteram privilégios da equipe.

A sessão Supabase e a sessão própria são ciclos diferentes. Encerrar sessões exige tratar ambos; desabilitar em um sistema precisa bloquear a sessão correspondente no outro. Exclusão do usuário Supabase não invalida imediatamente todo JWT emitido. Projetar revogação, limpeza de favoritos/tokens, exportação e exclusão como processos retomáveis, com retenção aprovada e tratamento de backups. Avatar e upload ficam fora do MVP para evitar infraestrutura sem valor imediato.

## 6. Matriz de fases

Modelos são recomendações de alocação usando exatamente os nomes apresentados pelo proprietário. Não pressupõem benchmark público desses sufixos nem alteram automaticamente o modelo da sessão. Esforço classifica raciocínio, não estima duração em horas.

| Fase | Criticidade | Dependências | Modelo | Esforço | Lote |
|---|---|---|---|---|---|
| F1 — Critérios de oferta, certificado e evidência; contrato único de elegibilidade | Crítica | Estado atual | GPT-6.2 Sol | Alto | 1 |
| F2 — Recuperação administrativa e jornada coerente de identidade pública | Crítica | Estado atual | GPT-6.2 Sol | Alto | 2 |
| F3 — Modelo institucional, evidências e saneamento piloto da EV.G | Alta | F1 | GPT-6.2 Sol | Alto | 3 |
| F4 — Motor de operações em massa com auditoria e retomada | Alta | F1, F2, F3 | GPT-6.2 Sol | Alto | 4 |
| F5 — Interface acessível de autorização por instituição | Alta | F4 | GPT-6.1 Sol | Médio | 5 |
| F6 — Primeira publicação assistida pelo novo fluxo | Alta | F3, F4, F5; evidências dos itens | GPT-6.2 Sol | Alto | 6 |
| F7 — APIs do perfil, sessões e privacidade | Alta | F2 | GPT-6.2 Sol | Alto | 7 |
| F8 — Páginas acessíveis do perfil e segurança | Alta | F7 | GPT-6.1 Sol | Médio | 8 |
| F9 — Dashboard, gestão institucional, suporte e auditoria pesquisável | Média | F3, F5, F7 | GPT-6.1 Sol | Médio | 9 |
| F10 — Observabilidade, publicação controlada e consultas medidas | Média | F6, F8, F9 | GPT-6.2 Sol | Alto | 10 |
| F11 — Evolução gradual do frontend público e integrações adicionais | Baixa | F10 | GPT-6.1 Sol | Médio | 11 |

As fases críticas precedem as altas, que precedem as médias e baixas. Lotes consecutivos podem ter modelo e esforço iguais e ainda assim permanecer separados por limites de escopo. Dentro de cada lote, descoberta, implementação e validação são sequenciais. Nenhum lote requer trocar de modelo no meio.

## 7. Roteiro e critérios de aceite por lote

### Lote 1 — GPT-6.2 Sol / Alto — F1

**Justificativa:** conciliar objetivo do catálogo, evidência e contrato técnico evita publicar dados incorretos em escala.

Entregar ADR do critério de certificado/custo, relatório reproduzível de bloqueios, validador compartilhado entre rascunho, aprovação, snapshot e publicação, verificações de datas/URL/evidência. Aceite: falhas retornam razões por atributo; oferta incompleta permanece invisível; exemplos sintéticos cobrem apto, bloqueado e snapshot inválido. O catálogo deve responder com falha controlada em vez de quebrar toda a página por um snapshot malformado.

### Lote 2 — GPT-6.2 Sol / Alto — F2

**Justificativa:** recuperação, vínculo de identidade e revogação atravessam múltiplos fluxos e exigem validação rigorosa.

Entregar recuperação/troca administrativa com tokens de uso único e revogação; impedir emissão concorrente após troca/desativação. Mapear os métodos públicos e habilitar somente os suportados no ambiente; decidir migração para Supabase com plano de conciliação e SMTP/entrega verificados. Aceite: conta pública nunca entra no painel; link expirado/reutilizado falha; segredo não aparece em logs; provedor indisponível produz mensagem compreensível. Convites ou mensagens de teste só são enviados a destinatários explicitamente autorizados.

### Lote 3 — GPT-6.2 Sol / Alto — F3

**Justificativa:** modelagem das instituições e da origem das evidências define o alcance correto da autorização coletiva.

Entregar migração compatível com RLS/revogações, distinção entre plataforma/ofertante/certificador, revisão da duplicata e piloto de até dez cursos, incluindo os diferentes certificadores. Aceite: cada atributo factual do piloto tem fonte e data; nenhuma generalização institucional sem escopo; imports preservam evidência e publicação anterior; migrations ensaiadas em homologação com histórico reconciliado. A relação entre ofertante e certificador fica explícita sem alterar silenciosamente a atribuição atual.

### Lote 4 — GPT-6.2 Sol / Alto — F4

**Justificativa:** concorrência, persistência do progresso e compensação precisam manter consistência sob falhas e reexecução.

Entregar APIs e executor do job, prévia congelada, seleção por versões, idempotência, resultados por item, cancelamento e reversão condicionada à versão. Aceite: interrupção retoma; replay não duplica publicação/auditoria; alteração após prévia retorna conflito; rebaixamento de papel interrompe execução futura; falha parcial não é apresentada como sucesso total. Validar com mais de mil itens sintéticos em homologação e parâmetros medidos do ambiente.

### Lote 5 — GPT-6.1 Sol / Médio — F5

**Justificativa:** contratos definidos permitem concentrar esforço na implementação de interface e acessibilidade.

Entregar filtros institucionais, seleção entre páginas, prévia, justificativa, confirmação, progresso e exportação de resultado. Aceite: operar integralmente por teclado, anunciar seleção e progresso, diferenciar todos os resultados da página atual, funcionar a 320 CSS px e zoom de 200%, manter foco e mostrar falhas por item. Axe e avaliação manual com leitor de tela verificam os novos fluxos; não há reintrodução de modo escuro.

### Lote 6 — GPT-6.2 Sol / Alto — F6

**Justificativa:** primeira operação real exige validar evidência e consistência entre banco, API e páginas públicas.

Entregar primeira publicação dos itens aptos e relatório de bloqueios restantes, sob a autorização já dada. Começar com o piloto de até dez; ampliar em execuções subsequentes de até 50 revisões cada, sempre com relatório. Aceite: histórico individual completo, totais reconciliados, páginas de detalhe acessíveis, itens inelegíveis sem exposição, reversão ensaiada. Os 1.031 cursos completos não são prometidos para uma interação; o ritmo depende das fontes e exceções. Não exigir nova aprovação editorial global dos mesmos itens só por mudar o mecanismo de execução.

### Lote 7 — GPT-6.2 Sol / Alto — F7

**Justificativa:** dados pessoais, exclusão e sessões em dois sistemas exigem desenho transacional e teste de isolamento.

Entregar serviços/endpoints para nome e preferências, consulta/revogação das sessões, mudança de canal com verificação e solicitações de exportação/exclusão. Aceite: uma conta não lê/edita outra; sessões revogadas deixam de acessar; troca de canal não transfere favoritos a outra identidade; exclusão cobre vínculos e tokens conforme retenção aprovada. Sem perfil público ou uso de consentimento presumido.

### Lote 8 — GPT-6.1 Sol / Médio — F8

**Justificativa:** APIs estabilizadas reduzem a complexidade das páginas e permitem foco em formulários compreensíveis.

Entregar resumo da conta, perfil, segurança e privacidade; atalhos a favoritos e preferências de alertas. Aceite: nome opcional editável, identidades verificadas identificadas, erros junto aos campos, estados vazios e de indisponibilidade, saída funcional e privacidade preservada em cache/indexação. Validar os métodos de login efetivamente habilitados sem expor credenciais em evidências de teste.

### Lote 9 — GPT-6.1 Sol / Médio — F9

**Justificativa:** a modernização operacional pode reaproveitar componentes, APIs e dados já consolidados.

Entregar recorte limitado: dashboard por instituição/fonte, fila por bloqueio, navegação conforme papel, comparação legível e busca de auditoria. Gestão completa de conectores e suporte público ficam em ciclos posteriores dentro desta fase, cada um limitado a uma entrega verificável. Aceite: indicadores abrem listas que reproduzem seus totais; nomes em português; listas grandes paginadas; acesso restrito no servidor; exportações não revelam dados pessoais sem necessidade.

### Lote 10 — GPT-6.2 Sol / Alto — F10

**Justificativa:** desempenho, migrations e resposta a falhas exigem medição do conjunto e ensaio de recuperação.

Entregar métricas de duração/falhas, trilha de operação, consultas medidas, revisão do middleware, homologação e runbook de release/rollback. Aceite: plano de consulta com dados representativos antes de novos índices; jobs dentro dos limites configurados; falha de Auth não derruba navegação anônima por dependência desnecessária; restore ensaiado; smoke tests cobrem catálogo, detalhe, painel, conta e job após deploy. Builds e testes de cada lote continuam obrigatórios antes disso; este lote não acumula todas as verificações para o final.

### Lote 11 — GPT-6.1 Sol / Médio — F11

**Justificativa:** uma base estável permite incrementos de experiência e integração com contratos conhecidos.

Entregar uma evolução por interação: migração de uma rota pública para React com paridade, um novo conector validado ou um provedor social configurado. Futuramente considerar alertas personalizados e sugestões editoriais por IA com revisão humana. Aceite: paridade funcional/acessível e medição antes/depois; nenhuma inclusão automática de cursos; novas integrações respeitam limites e configuração do serviço.

## 8. Práticas comuns de execução

- Cada lote termina com código/documentação revisáveis, testes proporcionais, typecheck/lint/build e evidência do fluxo que mudou. Migrations, integração e acessibilidade manual entram conforme o tipo de mudança, usando dados sintéticos e banco isolado.
- Mudanças em produção incluem prévia, contagem esperada, auditoria e plano de reversão; a autorização editorial atual não inclui apagar cursos, mudar fatos não verificados nem aprovar futuras importações automaticamente.
- O deploy mantém alinhamento entre commit, migration e versão observada em health; readiness inclui também as funções do produto, pois `SELECT 1` sozinho não comprova login, catálogo ou entrega de e-mail.
- Um lote de descoberta pode gerar bloqueio real; registrar o motivo e prosseguir com tarefas independentes. Não marcar uma fase concluída apenas porque a interface foi renderizada.
- Não foi executada suíte de testes neste estudo: não houve implementação. Leituras de produção e do repositório não equivalem a validação ponta a ponta de funções futuras.

## 9. Fontes consultadas

Código: `src/modules/editorial/{service,queries}.ts`, `src/modules/courses/{rules,presentation,service}.ts`, `src/connectors/real/evg-catalog.ts`, `src/modules/{authentication,public-account,sources,duplicates}/`, `app/admin/`, `app/conta/`, `app/api/`, `middleware.ts`, `prisma/schema.prisma`, `.github/workflows/validate.yml`.

Contexto: `CLAUDE.md`, ADRs e runbooks de importação/identidade, inventário de privacidade, roteiro de acessibilidade e `graphify-out/GRAPH_REPORT.md`. O grafo serviu de navegação; achados acima foram conferidos no código ou em produção. Nenhum novo Graphify foi executado.

Referências oficiais acessadas durante o estudo:

- [Supabase — changelog](https://supabase.com/changelog.md): alterações recentes examinadas; mudanças de SDK Kotlin/Swift não são aplicáveis ao projeto TypeScript.
- [Supabase — MFA](https://supabase.com/docs/guides/auth/auth-mfa): requer inscrição, desafio/verificação e autorização compatível com `aal2`; não basta habilitar um formulário.
- [Supabase — gestão de usuários](https://supabase.com/docs/guides/auth/managing-user-data): separação de dados de domínio, proteção da tabela e efeitos de exclusão sobre tokens.
- [Vercel — limites de Functions](https://vercel.com/docs/functions/limitations): parâmetros variam por configuração/plano; execução em segmentos não deve assumir duração ilimitada.
- [W3C — WCAG 2.2](https://www.w3.org/WAI/WCAG22/quickref/), [tamanho mínimo de alvos](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) e [autenticação acessível](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html): teclado, foco, alvos, colagem e auxílio de gerenciadores.

Limites: não houve inscrição em cursos, validação individual das 1.031 páginas, envio de mensagens, ensaio de login com contas reais, exclusão de dados ou alteração de configuração/deploy. O estudo não pressupõe que provedores sociais, SMS, SMTP ou MFA estejam operacionais sem um teste próprio.
