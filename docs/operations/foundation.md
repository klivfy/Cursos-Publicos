# Fundação persistente · registro histórico

Este documento descreve a primeira revisão da fundação. Para operar a versão atual, use o [README](../../README.md) e a [validação do MVP](../audit/mvp-validation.md).

Esta revisão acrescenta a camada de domínio ao protótipo. O frontend ainda utiliza o JSON original. A conexão pública, a sessão administrativa, as telas editoriais e os conectores pertencem à continuação. A presença de tabelas para alertas, relatos e importações não significa que esses fluxos estejam implementados.

## Desenvolvimento

Use Node 24, npm e Docker Compose. Copie .env.example para .env e preencha POSTGRES_PASSWORD e DATABASE_URL com valores locais correspondentes. O banco se chama curso_publico e o usuário curso. Configure APP_ENV=development. Nunca reutilize banco de produção.

Execute npm ci, npm run db:generate, npm run db:start, npm run db:migrate e npm run db:seed. O Compose expõe o banco somente em 127.0.0.1. O volume persiste após db:stop. db:reset exige confirmação explícita e bloqueia o ambiente de produção.

Todos os mocks entram em IN_REVIEW. O seed pode rodar novamente e preserva alterações editoriais existentes. Campos ambíguos e URL ausente permanecem rastreáveis no registro original e em warnings. O seed não publica cursos.

## Serviços já implementados

transition consulta o usuário ativo no banco e aplica o papel. O chamador deve obter userId da sessão administrativa antes de expor uma ação HTTP. Até a sessão estar implementada, esse serviço é de uso interno. A transação usa versão otimista para evitar perda de alterações concorrentes.

A publicação copia o conteúdo aprovado para publishedData. Edições posteriores alteram apenas o rascunho. Arquivamento remove o snapshot público e preserva o curso e seu histórico. listPublished consulta somente snapshots, exclui registros encerrados/suspensos e limita páginas a 30 itens. A busca inicial é por título, sem remoção de acentos. Os demais filtros ainda precisam ser ligados à interface.

create-admin lê senha exclusivamente de stdin, valida mínimo de 14 caracteres e usa Argon2id com 19 MiB, duas iterações e paralelismo 1. ADMIN_BOOTSTRAP_EMAIL vem do ambiente. Não existe senha padrão nem login web nesta revisão.

## Testes

npm run test:domain executa regras puras. Para test:integration use um banco vazio dedicado e APP_ENV=test. O teste escreve dados, incluindo usuários de teste, e nunca deve apontar a um banco compartilhado. A suite demonstra seed idempotente, autorização, publicação, preservação de snapshot, histórico e conflito entre edições concorrentes. Não usa reset automático.

O executor usado nesta revisão não possui Docker. A migração e o teste de integração foram executados com PostgreSQL 16.16 nativo, obtido da distribuição embedded-postgres em uma pasta temporária. Isso verifica o SQL e a persistência, mas não comprova a execução do Compose.

## Continuação

1. Implementar sessão administrativa, proteção CSRF, limitação de login e rotas autorizadas.
2. Ligar o catálogo ao serviço persistente, com DTO seguro, todos os filtros e busca normalizada.
3. Construir fila editorial e formulário de revisão usando os componentes existentes.
4. Implementar importação, mudanças, duplicatas, relatos e alertas.
5. Completar CI, operação, documentação de privacidade e ensaios E2E.

