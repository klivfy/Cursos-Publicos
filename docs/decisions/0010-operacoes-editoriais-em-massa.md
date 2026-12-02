# ADR 0010 — Operações editoriais em massa

Status adotado para o Lote 4.

A fila usa PostgreSQL com acesso pelo backend. A prévia persiste os cursos e suas versões por 30 minutos. Um editor ou administrador confirma a prévia que criou e registra a justificativa. Repetir a confirmação com o mesmo identificador e a mesma justificativa recupera o lote existente. O resultado completo é consultado pelo identificador. Administradores podem consultar e cancelar lotes da equipe.

## Contratos HTTP

As operações administrativas usam a sessão administrativa. Envie o token CSRF no corpo das mutações. As mutações validam a origem e têm limite de tentativas.

| Operação | Rota | Dados da operação |
|---|---|---|
| Prévia de aprovação ou publicação | `POST /api/admin/batches/preview/` | `action` igual a `APPROVE` ou `PUBLISH` e `selection` |
| Prévia de reversão | `POST /api/admin/batches/preview/` | `action` igual a `REVERT` e `originalBatchId` |
| Confirmação | `POST /api/admin/batches/` | `batchId`, `confirmed: true` e `reason` |
| Resultado | `GET /api/admin/batches/:id/?page=1` | Paginação de 50 itens e totais por situação |
| Cancelamento | `POST /api/admin/batches/:id/cancel/` | `reason` |
| Busca de cursos | `GET /api/admin/batches/courses/` | `kind`, `value`, `page` e os filtros opcionais de seleção |
| Exportação | `GET /api/admin/batches/:id/export/?format=csv` | `format=csv` ou `format=json`. Disponível para lotes encerrados. |

A seleção exige `scope: {kind, value}`. Use `CATALOG_INSTITUTION` para a instituição do catálogo atual, `OFFERER` para a ofertante, `CERTIFIER` para a certificadora ou `PLATFORM` para o nome exato da plataforma. Os três primeiros usam o identificador interno da instituição. Filtros opcionais incluem `sourceId`, `q`, `status` e `courseIds`. Sem `courseIds`, a prévia inclui todos os resultados do filtro até o limite de 2.500 cursos. Uma seleção explícita admite até 250 IDs. A resposta indica bloqueios de elegibilidade e duplicatas a decidir.

O processamento segue nos itens aptos e registra impedimentos e conflitos individualmente. A aprovação e a publicação são operações distintas. Uma duplicata pendente ou confirmada impede as decisões em massa enquanto as duas ofertas puderem concorrer. Se a curadoria concluir que são ofertas distintas, o descarte da sugestão libera a análise de elegibilidade. Cancelar interrompe itens pendentes. Para desfazer itens já gravados de um lote encerrado, confirme uma prévia de reversão.

## Processamento e auditoria

O executor assume até 25 decisões por segmento, com uma reserva de execução de 60 segundos. Cada item valida novamente a permissão da pessoa que confirmou, o estado do lote e a versão do curso. Uma transação reúne o efeito no curso, a auditoria e a conclusão do item. Um processo interrompido libera a fila ao expirar a reserva. Falhas transitórias têm até três tentativas com intervalo. Se o responsável perder acesso, o lote é cancelado e os itens pendentes são marcados com o motivo.

Uma reversão usa o estado anterior registrado no lote original e exige que a versão atual ainda seja a versão gravada por aquele lote. Ela restaura a situação editorial e a publicação anterior, com seus horários, e incrementa a versão do curso. O resultado aponta os itens já alterados por outra operação. O estado preservado para reversão e a reserva de execução ficam no banco.

## Execução

Aplicar as migrações pendentes antes de ligar o executor. Com a conexão de banco do ambiente, use:

```sh
npm run editorial:run-batches -- --segments=10
```

O comando processa até a quantidade solicitada de segmentos e encerra se não houver trabalho pronto. Para agendamento externo, a rota `GET /api/internal/editorial-batches/` aceita `Authorization: Bearer <CRON_SECRET>` e executa um segmento. Configure o segredo com pelo menos 32 caracteres e forneça a frequência no ambiente. A rota usa até 30 segundos e o executor inicia novos itens por até 15 segundos em cada execução.

O ensaio de carga usa dados sintéticos e banco isolado. Medições locais orientam o tamanho inicial dos segmentos. Em produção, acompanhe a duração por segmento e os itens agendados para nova tentativa antes de alterar a capacidade.

## Interface da curadoria

Em **Cursos → Operações em massa**, escolha o agrupamento e aplique os filtros. A seleção manual é mantida ao trocar de página. A opção **Todos os resultados da busca** usa os filtros aplicados, e a prévia confirma a quantidade antes de autorizar. A lista de itens inclui a comparação dos campos do rascunho ainda correspondente à versão registrada na prévia.

O histórico de **Lotes** recupera a prévia ou o resultado após fechar a página. A tela informa os resultados individuais, oferece atualização automática durante o processamento e permite baixar CSV ou JSON ao encerrar. O CSV inclui todas as páginas e protege células que poderiam ser interpretadas como fórmulas por aplicativos de planilha.
