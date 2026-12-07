# Conectores
Fontes FIXTURE disponíveis após db:seed: uma por sigla dos 24 exemplos locais. Execute pelo painel /admin/fontes ou pelos scripts de importação com administrador ativo.

```sh
npm run import:fixtures -- --dry-run
npm run import:source -- --source=fixture-ifrs
```

`ADMIN_BOOTSTRAP_EMAIL` identifica o administrador ativo que executa o CLI.

Para testar a publicação automática com dados demonstrativos fora de produção, configure `FIXTURE_AUTOMATIC_PUBLICATION=true` no processo do aplicativo ou do CLI. Execute primeiro o comando com `--dry-run` para ver as publicações previstas e os bloqueios. Uma execução efetiva publica as ofertas aptas e registra os motivos de bloqueio na execução da fonte. A configuração é desabilitada por padrão.

Um conector real precisa declarar suporte à publicação automática e fornecer dados verificados. O CSV local da EV.G segue o fluxo de importação manual. Consulte as [regras de publicação](../planning/acao-1-fontes-e-publicacao-automatica.md) e a [documentação da EV.G](first-real-source.md).

Consulte o [runbook de coletas agendadas](../operations/collection-schedule.md) para configurar o executor e verificar o contrato de cobertura, ausência e retirada.
