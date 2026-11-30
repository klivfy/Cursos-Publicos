# Operar importações
1. Verificar banco saudável em /api/health e source ativa/autorizada.
2. Entrar como ADMIN em /admin/fontes.
3. Executar simulação e conferir contagens.
4. Confirmar importação. Uma execução simultânea da mesma fonte recebe conflito.
5. Conferir status SUCCEEDED/PARTIALLY_SUCCEEDED/FAILED, rejeitados e histórico original.
6. Revisar cursos em /admin/cursos; aprovar e publicar separadamente.
7. Conferir catálogo e histórico.

A periodicidade é uma sugestão persistida. Ainda não há agendador automático; executar manualmente ou preparar agendamento após homologação. A fonte EV.G não é importada pelo painel: use a linha de comando conforme first-real-source.md. Em produção, a importação exige `--confirm-production-import` e uma simulação prévia do mesmo arquivo e lote nas últimas 24 horas.
