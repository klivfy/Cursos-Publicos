# Ação 7 — Homologação e liberação por fonte

A publicação automática valida cada oferta e grava a versão pública na mesma transação da coleta. O painel **Fontes e importações** registra execuções, publicações, bloqueios e retiradas. O painel **Relatos** recebe as ocorrências do catálogo e o painel **Privacidade** apoia a revisão e a remoção de texto.

## Critérios para homologação

- Aplicar as migrations `202612070001_automatic_publication`, `202612070002_collection_schedule` e `202612070003_report_triage` antes de iniciar o candidato. Usar banco separado, origem HTTPS e acesso de borda protegido para o preview remoto.
- Para o piloto sintético, autorizar uma única fixture, habilitar o executor e usar `FIXTURE_AUTOMATIC_PUBLICATION=true` apenas fora de produção. Conferir um curso elegível na API e na ficha pública após a primeira coleta. Repetir a coleta e comparar IDs e contagens. Conferir bloqueio por evidência insuficiente ou duplicata, preservação da última versão válida, expiração e retirada comprovada.
- A partir da ficha pública, enviar um relato fictício, localizar a referência, registrar uma decisão editorial e conferir o histórico. Validar a revisão de retenção, os papéis de acesso e a remoção auditada conforme o [procedimento de privacidade](report-privacy-runbook.md).
- Pausar a fonte durante uma coleta e confirmar que a execução anterior não publica após a pausa. Reativar e conferir que o próximo ciclo usa uma nova reserva. Ensaiar a reversão da alteração automática no detalhe de um curso e conferir API, ficha, histórico e pausa do curso.

## Liberação de uma fonte real

1. Registrar a confirmação da coleta recorrente, o endpoint oficial, a frequência permitida, os campos e evidências obrigatórios e o conector revisado. Simular a amostra documentada com itens aptos, duplicados, incompletos e expirados. Reconciliar os totais do relatório com a amostra. A habilitação por fonte depende de um conector registrado e do acesso público confirmado. A [matriz da ação 1](../planning/acao-1-fontes-e-publicacao-automatica.md) registra a situação atual.
2. Publicar a revisão homologada com o executor inicialmente desligado, usando a mesma revisão para migrations e aplicação. Configurar o administrador do executor, o segredo do agendador e o alerta de operação. Conferir o [procedimento de coletas](collection-schedule.md). Liberar o formulário público conforme a configuração aprovada de [privacidade](report-privacy-runbook.md).
3. Autorizar apenas a fonte piloto em **Fontes e importações**. Habilitar o executor e disparar a primeira coleta acompanhada. Registrar a versão, a fonte, o horário e o identificador da execução. Comparar total encontrado, publicados, bloqueados, retirados e itens rejeitados. Conferir as URLs públicas e a evidência da primeira amostra publicada.
4. Acompanhar os dois primeiros ciclos completos antes de liberar outra fonte. Conferir por ciclo as falhas do agendador, os eventos `collection_attention` e `collection_lease_recovered`, o horário da próxima coleta, as ausências sinalizadas e a fila de relatos. Tratar indisponibilidade do agendador como falha mesmo que o painel ainda mostre a última coleta como bem-sucedida. Pause a fonte diante de publicação indevida e confira as atualizações envolvidas antes de retomá-la.

## Pausa e reversão

- **Uma fonte.** Retire a permissão de coleta em **Fontes e importações**. A mudança invalida a reserva em andamento. A pausa preserva as ofertas já publicadas. Para reativar, confirme o motivo da pausa, restaure a permissão e acompanhe a primeira execução.
- **Um curso.** No detalhe, selecione **Reverter alteração automática no catálogo**, justifique e confirme. Em uma atualização, o painel restaura a versão pública anterior. Na primeira publicação, retira a ficha. Em uma retirada automática, restaura a publicação anterior. A reversão pausa a automação desse curso e registra a alteração no histórico. Se a versão mudou depois da alteração automática, revise o histórico e decida a correção editorial. Use **Retomar publicação automática na próxima coleta** quando a evidência estiver conferida.
- **Todo o executor.** Suspenda o disparo no agendador e publique a configuração com `COLLECTION_WORKER_ENABLED=false`. Para interromper uma fonte cuja coleta já começou, pause-a também pelo painel. Se a aplicação precisar voltar à revisão anterior, reverta o deployment. Preserve as migrations aditivas e o histórico. Reverter o deployment não desfaz publicações já gravadas.
- **Recebimento de relatos.** Desative `PRIVACY_REPORTS_ENABLED` e publique a configuração se for necessário interromper o recebimento. O atendimento de relatos existentes continua no painel da versão que contém a triagem.

## Situação da liberação em 07/12/2026

Na Vercel, `DATABASE_URL` e `DIRECT_URL` estão configuradas somente em Production. O ensaio foi feito com dados sintéticos em PostgreSQL separado e servidor em loopback. Ainda falta validar a borda de um preview HTTPS com banco dedicado. A EV.G permanece candidata à primeira liberação após a confirmação da coleta recorrente e da evidência oficial complementar. O CPS permanece manual. O canal de privacidade, o controlador e os textos públicos aprovados ainda precisam ser formalizados para habilitar os relatos em produção.

No piloto local, uma chamada sem credencial retornou HTTP 401. A primeira coleta autorizada publicou três ofertas da fixture IFRS. O disparo imediato seguinte retornou `idle`. Pelo navegador, um relato foi enviado e localizado no painel. A pausa da fonte manteve a ficha pública. A reversão da primeira publicação de uma oferta retornou a API a HTTP 404, pausou o curso e registrou a ação. Os testes de integração também confirmaram a restauração da versão pública anterior, o cancelamento de uma execução pendente após pausa e retomada e a preservação do catálogo em falhas de coleta.
