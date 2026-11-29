# Contrato
Interface CourseSourceConnector em src/connectors/core.ts:
- sourceKey, sourceName, version;
- canRun(context): permissão explícita;
- collect(context): RawSourceItem[], limite 100;
- normalize(item,context): dados de Course sem publicação;
- validate(course): advertências de domínio.

Implemente testes de formato, idempotência, itens inválidos, dry-run e mudanças. Conteúdo original mínimo deve permitir auditar a normalização. Não armazenar páginas inteiras sem necessidade.

Conectores remotos ainda não são executáveis. Antes de introduzir um: domínio fixo permitido, resolução DNS com rejeição de redes privadas, redirecionamentos bloqueados, HTTPS, timeout com AbortSignal, User-Agent identificável, streaming com limite de bytes, tipo de conteúdo esperado, cache ETag/Last-Modified e limites institucionais. Esses controles são condições de ativação, não funcionalidades de rede já implementadas.
