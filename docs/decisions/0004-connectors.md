# ADR 0004 — Fixtures primeiro, fonte real bloqueada
Status: adotado.
Conectores obedecem canRun, collect, normalize e validate. Fixtures são arquivos locais, sem tráfego externo.
A fonte EV.G possui adaptador formal que sempre nega coleta. A presença de um portal público não comprova autorização de coleta nem define contrato CSV. Não inferir endpoints a partir do nome de um host.
A ativação exige documento da origem, revisão de licença, política de frequência e testes de rede/SSRF antes de remover o bloqueio.

## Emenda · 30/11/2026: arquivo da EV.G em produção

A coleta pela rede continua bloqueada. O que muda é a importação de um **arquivo local** do CSV público da EV.G, operada por um administrador pela linha de comando, que antes só era permitida fora de produção. Por decisão do responsável pelo produto, ela passa a ser permitida em produção sob duas condições adicionais: a bandeira explícita `--confirm-production-import` e uma simulação bem-sucedida do mesmo arquivo (hash SHA-256) e do mesmo lote nas últimas 24 horas. Invariantes mantidas e cobertas por teste: `collectionAllowed=false`, arquivo local obrigatório, administrador ativo, até 50 itens por lote, tudo em `IN_REVIEW` e nenhuma publicação pela importação. A auditoria passa a registrar hash, data declarada, lote, ambiente e confirmação. O roteiro está em `docs/connectors/first-real-source.md`.
