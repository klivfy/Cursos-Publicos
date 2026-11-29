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
