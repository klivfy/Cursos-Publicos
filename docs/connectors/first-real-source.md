# Primeira fonte real da EV.G

Em 27/11/2026, a opção **Baixar catálogo em CSV** da [Escola Virtual Gov](https://www.escolavirtual.gov.br/cursos) apontava para [este download público](https://api-evg.enap.gov.br/v1/cursos/exportar/csv). O arquivo foi obtido uma vez pela rota exposta ao visitante, sem login, com HTTP 200, tipo `text/csv; charset=utf-8` e 1.191.987 bytes. O endereço histórico `/catalogo/exportar/csv` retornava HTML.

A exportação apresentou 13 colunas e 1.048 IDs distintos, sendo 1.030 registros classificados como Curso Aberto e 18 como Curso Exclusivo. O arquivo usa UTF-8 com separador `|`. Alguns campos contêm aspas literais sem delimitador de citação. O parser aceita esse caso com a aridade de cada registro ainda verificada. A Enap informa que suas [bases abertas podem ser reutilizadas](https://enap.gov.br/acesso-a-informacao/dados-abertos/). A frequência e a autorização para coleta automatizada sobre este recurso específico ainda não foram confirmadas. A API com credenciais descrita pelo [Observatório da Enap](https://observatorio.enap.gov.br/observatorio/playground-dados.php) é um caminho separado. A base de matrículas demográficas não foi coletada.

## Ensaio editorial

A migration `202611270004_evg_manual_source` registra a fonte `evg-catalog-file`. O adaptador `EvgCatalogFile` lê um arquivo local em desenvolvimento, teste ou homologação e, desde 30/11/2026, também em produção com confirmação explícita (veja "Importação em produção" abaixo). A execução exige administrador ativo e preserva `collectionAllowed=false`; o painel e a rotina automática não buscam o arquivo na rede.

1. Obtenha o arquivo pelo link público. Confirme a origem, o arquivo e a data antes de processar.
2. Configure `ADMIN_BOOTSTRAP_EMAIL` com um administrador ativo e aplique a migration.
3. Simule a importação. Remova `--dry-run` para gravar o lote em revisão.

```sh
npm run import:source -- --source=evg-catalog-file --file=/caminho/catalogo.csv --exported-on=2026-11-27 --limit=20 --dry-run
```

O limite por lote é de 50 cursos. Use `--offset=N` para continuar no mesmo arquivo, entre ofertas abertas. O adaptador rejeita arquivos acima de 4 MB, cabeçalhos inesperados, IDs duplicados e UTF-8 inválido. A execução registra o hash SHA-256 do arquivo, data declarada e posição do lote, sem expor a localização do arquivo. Os registros originais guardam somente campos necessários para verificar a importação. A íntegra do catálogo e os textos de apresentação não são distribuídos com o projeto.

A classificação Curso Aberto não confirma gratuidade, ingresso, prazo ativo, modalidade nem certificado. Os registros entram em `IN_REVIEW` com os campos faltantes e advertências. O editor deve confirmar a URL específica, gratuidade, forma de ingresso e evidência atual antes de poder aprovar e publicar. A origem remota segue fora do agendamento. O registro histórico `evg-official-pending` permanece desabilitado.

No ensaio local em `APP_ENV=staging`, o lote de 20 foi simulado e depois gravado com 20 registros originais e 20 cursos em revisão, todos sem publicação. Uma nova execução do mesmo arquivo e lote reportou 20 sem alteração, zero criados e zero atualizados.

## Importação em produção · 30/11/2026

Em `APP_ENV=production` a importação por arquivo exige duas condições a mais, ambas verificadas no código e cobertas por teste:

1. A bandeira `--confirm-production-import` na linha de comando. Sem ela, o adaptador recusa com essa instrução.
2. Uma simulação bem-sucedida (`--dry-run`) do **mesmo arquivo** (mesmo hash SHA-256), **mesmo `--offset` e mesmo `--limit`**, pela mesma fonte, nas últimas 24 horas. Sem ela, `importSource` recusa com HTTP 409.

Tudo o mais continua igual: arquivo local, nenhuma busca pela rede, `collectionAllowed=false`, administrador ativo, até 50 cursos por lote, todos em `IN_REVIEW`, nada publicado pela importação. O evento de auditoria registra o hash do arquivo, a data declarada, o lote, o ambiente e a confirmação.

Roteiro, numa sessão com `DATABASE_URL` de produção e `ADMIN_BOOTSTRAP_EMAIL` de um administrador ativo:

```sh
npm run import:source -- --source=evg-catalog-file --file=/caminho/catalogo.csv --exported-on=2026-11-30 --offset=0 --limit=20 --dry-run --confirm-production-import
```

```sh
npm run import:source -- --source=evg-catalog-file --file=/caminho/catalogo.csv --exported-on=2026-11-30 --offset=0 --limit=20 --confirm-production-import
```

Depois, revisar cada curso em `/admin/cursos/`: abrir `https://www.escolavirtual.gov.br/curso/<ID>`, confirmar gratuidade, modalidade, prazo, forma de ingresso, certificado e escolaridade, preencher a URL oficial e a evidência, aprovar e publicar com justificativa. Ofertas fora dos critérios ficam sem publicação, com o motivo registrado. Avance o lote com `--offset` somente quando a fila anterior estiver revisada.

No ensaio de 30/11/2026 com o CSV real (1.049 ofertas, 1.031 abertas, 18 exclusivas) em banco local, os 20 cursos do primeiro lote chegaram sem URL oficial, gratuidade, modalidade, escolaridade, certificado e evidência, que dependem da página oficial de cada curso.

## Lote completo em produção · 01/12/2026

As 1.031 ofertas abertas do arquivo de 30/11/2026 (SHA-256 `4fda3890…`) estão em produção em `IN_REVIEW`, em 21 lotes, sem nenhuma publicação. A aplicação seguiu uma exceção de procedimento (CLI oficial em réplica local, linhas aplicadas por SQL), registrada em `docs/audit/mvp-validation.md`. A revisão segue o roteiro acima, curso a curso. Um candidato a duplicata (IDs 318 e 627) aguarda decisão em `/admin/duplicatas`.

## Primeira oferta revisada em homologação local

O registro de ID 664 do CSV corresponde a [Métodos e Ferramentas para Inovação em Políticas Públicas](https://www.escolavirtual.gov.br/curso/664). Na revisão manual de 27/11/2026, a página oficial mostrou inscrições abertas, 25 horas, gratuidade e certificado após o cumprimento dos requisitos. As instruções mostram cadastro ou login para inscrição e início imediato. A classificação de ingresso sem seleção foi uma decisão editorial para esta oferta, inferida do fluxo de inscrição direta. A oferta a distância foi corroborada em [publicação oficial](https://www.anac.gov.br/assuntos/legislacao/legislacao-1/portaria-de-pessoal/2024/portaria-de-pessoal-356). Esse conjunto de evidências não foi aplicado aos demais registros.

O lote isolado foi importado com `--offset=341 --limit=1` no arquivo de 27/11/2026. O ensaio em loopback verificou rejeição da aprovação com dados incompletos, edição da evidência, aprovação sem exposição ao catálogo, publicação na API e na página de detalhes, e arquivamento. Após arquivar, a consulta pública voltou a responder 404 e o histórico permaneceu com cinco eventos. Não foi feita inscrição na EV.G nem publicação externa.
