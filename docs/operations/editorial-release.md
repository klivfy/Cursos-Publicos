# Implantação e reversão da operação editorial

## Métricas e auditoria

Nos logs de runtime da Vercel, filtre eventos JSON pelo nome e pelo horário do deploy.

| Evento | Leitura |
| --- | --- |
| `editorial_batch_segment` | `durationMs` mede o segmento inteiro. `queueDelayMs` mede o intervalo desde a disponibilidade do trabalho quando o executor obteve o lease. `processed` inclui tentativas reagendadas. Os campos `succeeded`, `blocked`, `conflict`, `retried` e `failed` detalham o resultado do segmento. |
| `editorial_batch_item_error` | Falha técnica de item, correlacionada pelo identificador do lote. Consulte o relatório para verificar o reagendamento ou a falha final. |
| `import_completed` e `import_failed` | Duração de importação por fonte. Abra a execução correspondente para entender o resultado e a quantidade de ofertas. |

O evento de segmento indica fila vazia (`idle`), trabalho devolvido à fila (`queued`), conclusão (`complete`), interrupção (`interrupted`) ou erro de infraestrutura (`error`). Use o histórico do lote para o resultado final. Na auditoria persistida, `EDITORIAL_BATCH_FINISHED` registra a situação e as contagens finais por estado. Confirmação e cancelamento também ficam na trilha. Logs de segmento trazem o identificador técnico do lote e contagens.

O segmento inicia no máximo 25 tentativas e para de iniciar itens após 15 segundos contados desde o início da chamada. Cada transação reserva até 1 segundo para obter conexão e tem orçamento de 3 segundos, com limite SQL de 2,5 segundos por instrução. A rota tem limite de 30 segundos e o lease dura 60 segundos. Se uma função for encerrada antes de liberar o lease, o executor retoma o lote depois da expiração. Em falhas, confira duração, atraso, repetição de erros e crescimento da fila antes de disparar outro segmento.

## Medição local de consultas

Com `APP_ENV=test` e `DATABASE_URL` apontando para um banco isolado em loopback, use um slug publicado e a chave de uma fonte representativa.

```sh
npm run db:explain-editorial -- --slug=<slug-publicado> --query=tecnologia --source=<chave-da-fonte>
```

O comando usa os SQLs do catálogo e do detalhe e registra planos de referência para a seleção de candidatos da fila e a listagem de auditoria. Também mede o caminho completo do painel e da fila usando os serviços da aplicação. Execute `ANALYZE` na cópia de teste após carregar um conjunto grande. Guarde a distribuição dos dados, a versão do PostgreSQL e os planos da mesma revisão para comparação futura.

### Linha de base do Lote 10

Ensaio em PostgreSQL 16 local com 1.418 cursos e 2.472 eventos de auditoria. A fonte sintética incluiu 1.031 rascunhos bloqueados e 300 publicações. A pesquisa do catálogo usou o termo “tecnologia”.

| Consulta | Tempo de execução no PostgreSQL | Perfil observado |
| --- | ---: | --- |
| Página do catálogo | 4,745 ms | Ordenação e junção com índice existente de instituição da publicação |
| Facetas do catálogo | 6,602 ms | Expansão das facetas e agregação |
| Resumo do catálogo | 7,025 ms | Agregação sobre publicações |
| Detalhe por slug | 0,045 ms | Índice existente de slug publicado |
| Seleção de candidatos da fila | 0,453 ms | Paginação pelo índice da chave primária |
| Primeira página da auditoria | 0,638 ms | Varredura e ordenação |

O caminho completo do painel levou 110 ms e o da fila 97 ms nesta execução. Os planos locais orientam os pontos a medir na infraestrutura de destino. Use repetição das amostras e volume equivalente antes de decidir se vale criar índices ou materializar contagens.

## Homologação e promoção

1. Confirme a revisão que passou no CI e o projeto de destino. Prepare uma homologação com acesso restrito e banco separado. Use os segredos do ambiente para a conexão, chave de sessão e `CRON_SECRET`.
2. Confirme que há uma cópia recuperável e execute `npm run db:migrate` com a conexão autorizada. Para o pooler compartilhado do Supabase, use a porta 5432 em modo de sessão no `DIRECT_URL`, com TLS. Confira as migrations aplicadas no Prisma, o destino e a compatibilidade do código anterior com o esquema atualizado.
3. Crie o deployment da revisão. Em produção, teste o deployment candidato antes de promovê-lo ao domínio. Registre a versão esperada, o deployment anterior e um curso conhecido publicado nessa revisão.
4. Execute `npm run smoke:check` com `SMOKE_MODE=release`, `SMOKE_BASE_URL`, `SMOKE_EXPECTED_ENV`, `SMOKE_EXPECTED_VERSION` e `SMOKE_COURSE_SLUG`. Forneça `SMOKE_ADMIN_SESSION` e `SMOKE_ACCOUNT_SESSION` como valores de sessões efêmeras de contas dedicadas, sem o nome do cookie. Forneça também `CRON_SECRET`. Se usar a proteção da Vercel, injete `SMOKE_VERCEL_BYPASS` com a credencial autorizada do deployment. Revogue as sessões de teste após a verificação.
5. Observe os logs de execução e a disponibilidade das rotas. O smoke confere catálogo, detalhe, painel e perfil autenticados, redirecionamentos anônimos e o `HEAD` do executor. O `HEAD` legítimo retorna 204 com `X-Editorial-Worker: ready` e apenas consulta as tabelas da fila. O `GET` autenticado processa trabalho. Faça o ensaio de execução e de reversão com um lote sintético na homologação.
6. Promova somente o candidato conferido. Repita o smoke no domínio público. A publicação assistida da EV.G segue o [procedimento do piloto](evg-pilot-publication.md).

## Se houver regressão

1. Pause o acionamento do executor e demais gravações relacionadas. Registre versão, sintomas, horário e lotes afetados. Use o painel para cancelar itens pendentes ou ensaiar a reversão editorial conforme o histórico e as versões.
2. Reaponte o domínio na Vercel para o deployment anterior compatível. Confirme revisão e domínio e reaplique o smoke adequado à versão restaurada. Use o modo público se a revisão anterior não tiver as novas rotas. Registre os testes autenticados que a versão suporta.
3. Para perda ou corrupção no banco, restaure a cópia em um destino vazio e protegido, confira o resultado e planeje a troca da conexão. Avalie gravações após a cópia e requisitos de retenção antes da troca. Siga o [roteiro de backup](backup-restore.md).
4. Reative o acionamento somente depois de verificar a fila, os leases e a revisão que serve o domínio. Confira a promoção automática antes de liberar novos deploys.
