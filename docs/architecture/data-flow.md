# Fluxo dos dados
1. Cadastro autorizado de fonte e instituição.
2. Conector local lê até 100 itens. A fonte precisa estar ativa, pública e autorizada.
3. ImportRun identifica conector, versão, responsável, modo e contagens.
4. RawSourceRecord guarda JSON mínimo, URL e SHA-256; formato inválido fica REJECTED.
5. A normalização gera os dados do curso. O fluxo manual registra um rascunho em revisão.
6. O fluxo automático valida a evidência, confere duplicatas de ofertas publicadas e grava o snapshot na mesma transação. Repetições equivalentes mantêm o curso e sua versão pública.
7. Pontuação explicável cria DuplicateCandidate a partir de 70 pontos. O fluxo automático bloqueia a oferta com possível duplicata e preserva a publicação existente.
8. O histórico registra a execução, os bloqueios e as publicações. No fluxo manual, o editor aprova e publica o snapshot.
9. Catálogo aplica filtros e paginação SQL sobre snapshots; não consulta mocks.
10. Relatos alimentam revisão, resolução identificada e auditoria.

O seed usa o mesmo normalizador das fixtures, preserva slugs e não publica. Cada instituição tem uma fonte FIXTURE. Datas são fixas e demonstrativas. A origem real EV.G é cadastrada desabilitada.

Importação usa trava transacional PostgreSQL por fonte, transação com limite de 30 segundos e controle de versão por curso. Falha operacional desfaz os itens da execução e registra FAILED separadamente. Erros de normalização permitem PARTIALLY_SUCCEEDED. Dry-run registra execução e contagens, sem alterar cursos ou originais.
