# Backup e restauração
Não foi executado backup de produção. Configurar serviço PostgreSQL em arquivo pg_service.conf privado, sem credenciais em scripts.

Exemplo para operador com PGSERVICE apontando ao banco correto:
```sh
pg_dump --format=custom --file=curso-publico.dump
pg_restore --list curso-publico.dump
```

Criptografar e copiar backup para armazenamento independente com acesso restrito. Incluir política de retenção e teste de restauração mensal. Nunca versionar dumps, .env ou a caixa de e-mails local.

Restaurar primeiro em banco vazio separado, com PGSERVICE apontando ao destino e comando pg_restore --no-owner --exit-on-error --dbname=service=curso_publico_restore curso-publico.dump. Verificar contagens, migrations, login e publicação antes de qualquer troca de ambiente. Não restaurar sobre produção ativa.

Rollback: preservar backup, parar mutações, reverter aplicação somente se schema for compatível. Migrations são progressivas; não inventar down destrutivo. Mudanças incompatíveis exigem plano aprovado de restauração.

## Ensaio local automatizado

Instale `pg_dump` e `pg_restore` 16. Crie dois bancos locais descartáveis com nomes terminados em `_test`. A origem deve ter as migrations e o seed ou ter passado pelo CI. O destino deve estar vazio. Pare a aplicação apontada para a origem para que a comparação use dados estáveis.

Exporte `APP_ENV=test`, `DATABASE_URL` da origem e `RESTORE_DATABASE_URL` do destino, sem gravar as credenciais no histórico do shell. Use `POSTGRES_BIN_DIR` se os utilitários não estiverem no PATH.

```sh
npm run db:rehearse-restore
```

O comando rejeita conexões não locais, nomes iguais e destino com objetos de aplicação. Gera um dump customizado em diretório temporário privado, restaura em uma transação e compara o conteúdo por contagem e impressão digital de cada tabela. O dump temporário é excluído ao término. O banco restaurado permanece disponível para inspeção.

Ensaio em 27/11/2026 com servidor e cliente PostgreSQL 16.16. O destino reproduziu o conteúdo de 14 tabelas, com 3 migrations e 25 cursos sintéticos, incluindo um registro criado pela integração. O ensaio não verifica a rotina de cópias externas, a criptografia do armazenamento de produção ou a restauração sobre infraestrutura remota.

Ensaio em 30/11/2026 com servidor e cliente PostgreSQL 16.15, sobre o esquema atual. A origem foi criada só pelas 9 migrations, com o seed, os dados de `tests/prepare.ts` e uma linha sintética em cada tabela de conta pública (`PublicAccount`, `PublicAccountSession`, `PublicAccountToken` e `PublicAccountFavorite`, respeitando as restrições de CHECK). O destino reproduziu o conteúdo das 18 tabelas, com 9 migrations, 25 cursos e as 4 linhas de conta (dump de 73.396 bytes). O resultado é `restauracao_conferida`.

A restauração preservou o RLS exatamente: 4 de 18 tabelas com RLS na origem e 4 de 18 no destino. As 4 são as tabelas de conta, porque só as migrations `202611290001` e `202611290002` executam `ENABLE ROW LEVEL SECURITY`. As outras 14 ficam sem RLS num banco criado apenas pelas migrations. Em produção elas têm RLS porque o Supabase o habilita em tabelas novas, algo que este ensaio não reproduz. Se um ambiente for criado fora do Supabase e expuser uma API direta ao banco, habilite o RLS nessas tabelas ou aplique uma migration explícita. Os papéis `anon`, `authenticated` e `service_role` não existem no PostgreSQL local, então a ausência de grants para eles não foi verificada aqui.

Depois deste ensaio, a migration `202611300002_rls_application_tables` habilitou o RLS nas outras 13 tabelas de aplicação e retirou as permissões da API. Num banco criado pelas dez migrations, só `_prisma_migrations` fica sem RLS. O dump de um banco assim preserva o RLS, como mostrou este ensaio; já as permissões dos papéis da API não são restauradas com `--no-privileges`, o que é o desejado para estas tabelas.

## Ensaio do Lote 10

O comando também compara os indicadores de RLS, definições de índices, restrições e políticas. O ensaio local reproduziu 24 relações, 15 migrations, 1.418 cursos, RLS em 23 relações e 142 objetos de estrutura. O dump sintético ocupou 171.330 bytes. A cópia foi usada para subir a aplicação em modo de homologação e conferir as rotas públicas e autenticadas.

A validação da infraestrutura remota inclui teste com as permissões reais dos papéis, TLS, política de retenção e restauração de uma cópia gerenciada em destino isolado. O ensaio local preserva a estrutura com os dados sintéticos e usa `--no-privileges` para aplicar separadamente as permissões do ambiente de destino.
