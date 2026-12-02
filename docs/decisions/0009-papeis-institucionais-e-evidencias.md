# ADR 0009 — Papéis institucionais e evidências da revisão

Status adotado para o Lote 3. Conferência das ofertas em 01/12/2026.

- **Plataforma** é o ambiente onde o curso pode ser acessado. A fonte de importação tem um campo próprio para esse nome. A coleta da EV.G continua pelo arquivo oficial.
- **Instituição ofertante** e **instituição certificadora** são referências independentes e opcionais. O campo original `institutionId` continua sendo a instituição usada pelo catálogo já publicado. Atribuir um papel exige uma fonte que o confirme. Em particular, o rótulo **Conteudista** não define quem oferta ou certifica.
- Cada evidência associa um conjunto de atributos a um endereço HTTPS, um trecho curto e a data da conferência. Ela fica junto ao rascunho e ao histórico de revisão. Alterar um atributo no painel desvincula a evidência anterior desse atributo, preservando o registro no histórico. A reimportação conserva os valores conferidos e indica as divergências trazidas pela fonte. A curadoria pode comparar o novo registro original com a evidência anterior.
- O idioma é registrado à parte. A pontuação de duplicatas deixa de sugerir pares quando os dois idiomas estão informados e são diferentes.

## Escopo da conferência da EV.G

O piloto contém dez fichas com inscrições abertas observadas na página de cada oferta. As páginas específicas confirmam que o curso é gratuito, tem certificado após cumprimento dos requisitos e permite iniciar após inscrição. A página do serviço no Gov.br confirma curso on-line e gratuidade do serviço, que inclui a etapa de emissão do certificado. O CSV oficial identifica cada um dos dez registros como **Curso Aberto** e informa o certificador correspondente. A associação de critérios do serviço se aplica às ofertas verificadas, sem inferência para os demais registros.

O campo de ofertante fica sem atribuição nos dez casos. As fontes consultadas não identificam esse papel de forma inequívoca para a edição atual de cada oferta. O certificador é **TCU** para os IDs 252, 257, 258, 278, 280 e 281, e **Enap** para 318, 627, 664 e 956. **Escola Virtual Gov** é a plataforma de todos os casos.

A comparação dos cursos 318 e 627 sustenta descartar a sugestão de duplicata. Os cursos têm endereços e inscrições próprios, estão em português e espanhol e foram lançados em datas diferentes. O descarte registra a decisão editorial e preserva as duas ofertas. [Ficha 318](https://www.escolavirtual.gov.br/cursos/inteligencia-emocional) e [ficha 627](https://www.escolavirtual.gov.br/cursos/inteligencia-emocional-2).

As dez referências individuais, a data e a versão esperada de cada rascunho estão no manifesto. [Manifesto do piloto](../connectors/evg-piloto-f3.json), [serviço no Gov.br](https://www.gov.br/pt-br/servicos/inscrever-se-em-cursos-autoinstrucionais-na-escola-virtual-de-governo) e [exportação oficial da EV.G](https://api-evg.enap.gov.br/v1/cursos/exportar/csv).

O SHA-256 da exportação consultada foi `4fda38904145e2d9f4f88ea63efd28c63d667cf402f7ab8a92d509dba141a0ac`, o mesmo arquivo registrado no histórico da importação.

## Aplicação e conferência

Aplicar as migrações pendentes com Prisma no ambiente de destino. A migração acrescenta colunas a tabelas existentes, mantendo RLS e as revogações. Ela cadastra o TCU no diretório e preenche o nome da plataforma nas duas fontes conhecidas.

No banco já contendo os cursos e os dados originais da importação, confira a prévia. Para gravar as revisões, use `ADMIN_BOOTSTRAP_EMAIL` de editor ou administrador ativo.

```sh
npm run editorial:review-evg-pilot
npm run editorial:review-evg-pilot -- --apply
npm run editorial:diagnose -- --institution=enap-catalog-institution --details
```

A prévia confere origem, título, dados originais, versão do rascunho e os requisitos editoriais antes da primeira alteração. Cada edição é transacional e auditada. Se a execução parar no meio, repetir o comando preserva revisões já aplicadas e recusa cursos que mudaram para outra versão. A decisão sobre a duplicata é registrada depois das revisões e somente se ainda estiver pendente.

As fichas ficam em revisão para aprovação na etapa editorial prevista. Reconcilie quantidade de cursos revisados, eventos de histórico e decisão da duplicata antes da publicação do piloto.

No ensaio em PostgreSQL 16 isolado, o recorte das dez fichas gerou dez revisões, cinco entradas de evidência por curso, dois certificadores e um descarte de duplicata. A repetição aplicou zero alterações. O diagnóstico apontou dez cursos aguardando aprovação e zero bloqueios nos campos exigidos pelo Lote 1.
