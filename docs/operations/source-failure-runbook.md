# Fonte com falha
Consultar ImportRun e lastErrorMessage; não insistir contra bloqueio ou rate limiting.
Falha operacional conserva a publicação e reverte a transação dos itens. Desativar fonte se necessário, investigar formato/permissão e registrar correção. Após correção, simular, executar uma única importação e revisar diferenças.
O painel mostra contagens e status. Logs estruturados omitem respostas externas, senhas, tokens e e-mails. Para configurar alertas do executor e acompanhar suas retentativas, consulte o [runbook de coletas agendadas](collection-schedule.md).
