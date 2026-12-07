# Ação 1 — Fontes e regras de publicação automática

Em 07/12/2026, o endpoint de saúde de produção retornou HTTP 200, ambiente `production`, banco `ok` e versão `15e3c0e`. A versão coincide com a revisão consultada de `origin/main`. A API pública retornou uma oferta, de uma instituição. A documentação registra 1.031 importações da EV.G em revisão em 30/11. Esse número descreve a importação histórica e não foi reconferido no banco. [Endpoint de saúde](https://cp.toolsfy.com.br/api/health/) · [Catálogo público](https://cp.toolsfy.com.br/api/courses/) · [Registro da importação](../connectors/first-real-source.md)

## Matriz de fontes

| Fonte | Acesso e evidência observada | Frequência e decisão |
| --- | --- | --- |
| EV.G / Enap — `evg-catalog-file` | O CSV público respondeu HTTP 200 em 07/12. Foram identificados 1.051 IDs distintos, com 1.033 cursos abertos e 18 exclusivos. Contém ID, título, carga horária, certificador e tipo da oferta. A coluna de disponibilidade em dias não representa prazo de inscrição. O arquivo não comprova gratuidade, modalidade, ingresso ou gratuidade do certificado por oferta. O importador atual lê arquivo local. | **Candidata prioritária.** Confirmar condições de coleta recorrente e obter uma fonte oficial complementar para os campos obrigatórios. A ENAP informa a possibilidade de reutilização de bases abertas, mas a frequência e as condições deste recurso ainda precisam ser verificadas. [CSV](https://api-evg.enap.gov.br/v1/cursos/exportar/csv) · [Dados abertos da Enap](https://enap.gov.br/acesso-a-informacao/dados-abertos/) · [Importador atual](../connectors/first-real-source.md) |
| EV.G / Enap — fichas oficiais e `evg-official-pending` | A ficha do curso 664 respondeu HTTP 200 com a estrutura inicial da aplicação web. A consulta direta ao HTML não forneceu os dados necessários para validar a oferta. A documentação registra evidência manual para essa ficha. O adaptador `evg-official-pending` está desabilitado. | **Complemento em avaliação.** Preferir exportação, API ou integração oficial que relacione os campos ao ID externo. Verificar cobertura, estabilidade, limites e condições de acesso antes de agendar. [Ficha 664](https://www.escolavirtual.gov.br/curso/664) · [Observatório da Enap](https://observatorio.enap.gov.br/observatorio/playground-dados.php) · [Adaptador](../../src/connectors/real/adapter.ts) |
| Centro Paula Souza — `cps-mooc` | A página pública respondeu HTTP 200 e informa acesso gratuito e certificado após as atividades em termos gerais. Na revisão documentada, a sala de Gestão do Tempo conduz ao login, e a carga horária não estava confirmada na ficha pública. O cadastro é manual, com `collectionAllowed=false`. | **Manter como fonte manual.** Avaliar um feed oficial com identificadores estáveis e cobertura por oferta. Frequência e condições da coleta automatizada ainda sem confirmação. [Catálogo CPS](https://cursosmooc.cps.sp.gov.br/) · [Revisão documentada](../connectors/public-course-review.md) · [Cadastro da fonte](../../prisma/migrations/202611270005_cps_manual_source/migration.sql) |
| Fontes `fixture-*` | Registros sintéticos para desenvolvimento e testes. | **Aptas para homologação.** Exercitar o fluxo com dados sintéticos, com exclusão permanente do catálogo de produção. [Seed](../../scripts/seed.ts) |

O piloto pode começar com dados sintéticos. A EV.G é a primeira candidata real, condicionada à comprovação dos campos exigidos e à confirmação das condições de coleta. Como ponto de partida, propõe-se uma coleta diária por fonte real, limitada à frequência admitida pelo provedor. Até essa confirmação, a frequência permanece indefinida e a coleta recorrente fica desabilitada. Registrar por fonte endpoint, evidências aceitas, versão do mapeamento, cadência, limites, fuso e critério para reconhecer uma coleta completa.

## Regras para a etapa 2

**Elegibilidade.** Reusar `publicationIssues` com `requireApproval: false` e preservar a exigência de certificado gratuito para ofertas reais. Exigir título, instituição e fonte identificadas, ID externo estável, slug válido, link HTTPS oficial específico da oferta, modalidade confirmada, gratuidade do curso, certificado com emissão gratuita e ingresso elegível conforme as regras atuais. Validar coerência de sorteio e datas. Guardar URL da evidência, trecho verificável, data efetiva da verificação e referência à execução. Admitir evidência geral da instituição somente quando seu escopo abranger explicitamente a oferta. [Regras vigentes no código](../../src/modules/courses/rules.ts)

**Dados opcionais.** Carga horária, escolaridade e datas podem ficar sem preenchimento quando a fonte não as informar. Se a carga horária vier preenchida, aplicar os limites do validador. Exibir inscrições como “a confirmar” quando faltar evidência de status. Só exibir “fluxo contínuo” ou “inscrições abertas” com evidência explícita. Registrar cada bloqueio de elegibilidade com motivo e reavaliá-lo em coletas posteriores. A publicação dos itens aptos é imediata após a validação.

**Atualização e legado.** Usar a chave `(fonte, ID externo)` para atualizar o mesmo curso e manter seu slug e histórico. Uma coleta idêntica não cria curso nem revisão adicional. Atualizações contraditórias ou incompletas mantêm o último snapshot válido e geram ocorrência operacional. Correções administrativas ou retiradas deliberadas devem prevalecer sobre a próxima coleta até que o administrador libere a alteração. Rascunhos históricos, inclusive os da EV.G, podem ser reavaliados pela mesma regra quando houver evidência atual. Na dúvida sobre duplicidade entre fontes, preservar o registro público existente e deixar a nova ocorrência sinalizada.

**Expiração e retirada.** Usar o prazo oficial de inscrição para exibir “Encerrado” a partir do instante de encerramento. Datas sem horário seguem o fim do dia no fuso documentado da fonte, representado pelo início do dia seguinte. Cursos encerrados saem dos resultados de inscrições abertas e preservam a ficha com o status correto. Confirmação oficial de retirada, invalidade ou inelegibilidade retira a oferta do catálogo e preserva o histórico. Se um curso sumir do feed, sinalizar para verificação após duas coletas completas e bem-sucedidas em horários distintos. Falhas, respostas parciais e feeds sem garantia de cobertura não contam como ausência. Para reativar uma oferta retirada automaticamente, exigir nova confirmação da fonte e reaplicar a elegibilidade.

## Cenários de aceite

| Cenário | Resultado esperado |
| --- | --- |
| Curso de fonte habilitada com todos os campos comprovados | Publicação automática com origem auditável. |
| Curso marcado apenas como “Curso Aberto” no CSV | Registro importado com motivos de bloqueio, sem snapshot público novo. |
| Certificado confirmado com emissão paga ou sem confirmação do custo | Oferta inelegível para publicação automática. |
| Mesmo ID em nova coleta válida | Mesmo curso e URL pública. Atualizar apenas se os dados públicos mudarem. |
| Prazo vencido ou retirada confirmada | Prazo vencido aparece como encerrado. Retirada confirmada remove a oferta pública. |
| Coleta falha, parcial ou com uma ausência isolada | Preservar a oferta pública anterior. |
| Curso retirado pelo administrador reaparece no feed | Preservar a decisão administrativa. |

O piloto real depende de registrar as condições de acesso da primeira fonte e simular uma amostra que inclua casos aptos, incompletos, encerrados e duplicados. Medir a cobertura de cada campo obrigatório e reconciliar os totais antes de habilitar a publicação dessa fonte.
