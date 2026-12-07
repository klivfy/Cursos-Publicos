# Coletas agendadas

O executor processa uma fonte vencida por chamada. O intervalo é configurado em **Fontes e importações**, em segundos. A reserva da execução dura 90 segundos e pode ser recuperada depois desse prazo. As chamadas concorrentes reservam fontes distintas. O conector tem 15 segundos para entregar o catálogo da fonte à importação.

## Homologação e agendamento

1. Aplique as migrations no banco isolado. Configure `COLLECTION_WORKER_ENABLED=true`, o e-mail de um administrador ativo dedicado em `COLLECTION_WORKER_EMAIL` e `FIXTURE_AUTOMATIC_PUBLICATION=true` fora de produção. Use uma fonte demonstrativa ativa, com coleta autorizada.
2. Execute `npm run collection:run-due`. Confira o resultado na página de fontes. Uma segunda chamada pode processar outra fonte vencida. O campo **Próxima coleta automática** informa quando a mesma fonte volta a ficar disponível.
3. Para chamadas HTTP, configure `CRON_SECRET` com pelo menos 32 caracteres. Aponte um agendador para `GET /api/internal/collections/` com o cabeçalho `Authorization: Bearer <CRON_SECRET>`. Use HTTPS e guarde o valor no armazenamento de segredos do agendador. Configure o disparo a cada minuto, ou em um intervalo compatível com a quantidade de fontes e o limite da infraestrutura. Cada disparo trata uma fonte.
4. Num host permanente com Node e acesso ao banco, é possível disparar diretamente pelo cron do sistema. Configure o ambiente do serviço com as variáveis acima e encaminhe a saída ao coletor de logs.

```cron
* * * * * cd /caminho/da/aplicacao && npm run collection:run-due
```

Use apenas um dos mecanismos de disparo. Para pausar todas as fontes, desabilite `COLLECTION_WORKER_ENABLED`. Para pausar uma fonte, desative-a ou retire a permissão de coleta no painel. A mudança invalida a reserva da execução em andamento. O [roteiro de liberação](automatic-publication-release.md) descreve como reverter uma alteração no catálogo. Só conectores registrados com suporte a publicação automática e a coletas agendadas participam do executor. O CSV manual da EV.G depende de integração oficial complementar para participar.

## Retentativas e acompanhamento

O painel registra o último sucesso, a última falha, a próxima execução, falhas consecutivas e o resultado de cada coleta agendada. Após uma falha ou coleta parcial, o executor tenta novamente em 15 e 30 minutos. Depois retoma o intervalo normal da fonte. Se uma fonte estiver ocupada, a tentativa é adiada por um minuto.

Configure o monitor de operações para alertar sobre HTTP 502 no disparo ou sobre o evento `collection_attention` nos logs da aplicação. O CLI retorna código 1 para falha ou coleta parcial. O alerta identifica a fonte, o resultado, o número de falhas consecutivas e a próxima execução. Monitore também `collection_lease_recovered` para identificar execuções interrompidas. Uma execução sem fontes vencidas retorna `idle`.

## Cobertura, expiração e retirada

- O conector declara `complete: true` somente quando a fonte garante que a resposta cobre o catálogo inteiro. Respostas vazias, parciais ou que contenham registros rejeitados não contam como ausência. A presença confirmada de uma oferta zera seu contador.
- Ausências contam no máximo uma vez por intervalo da fonte. Duas coletas completas em intervalos distintos sinalizam a oferta no painel para conferência. A publicação é preservada enquanto houver apenas evidência de ausência.
- Uma retirada automática exige confirmação explícita do conector, identificador estável e URL HTTPS da evidência. A publicação sai do catálogo e mantém histórico. Se a oferta reaparecer com dados válidos, pode voltar ao catálogo. Uma retirada administrativa segue a regra de retomada da decisão editorial.
- O catálogo confere o prazo oficial de inscrições em cada consulta. Ao atingir o encerramento, a ficha exibe **Encerrado** e a oferta sai das buscas por inscrições abertas. Para datas sem horário, o conector deve normalizar o instante de encerramento conforme o fuso documentado da fonte.
