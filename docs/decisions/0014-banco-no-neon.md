# ADR 0014: banco de produção no Neon

Decisão de 24/12/2026. O PostgreSQL de produção passa do Supabase para o Neon. A troca só vale depois da restauração e da conferência dos dados descritas abaixo.

## Contexto

O projeto Supabase de produção foi pausado e o catálogo passou a responder 503 em `/api/health/`. No plano gratuito do Supabase, um projeto pausado só volta por ação manual. O Curso Público usa PostgreSQL comum por meio do Prisma. Só o acesso público por link ou SMS depende do Supabase Auth.

## Decisão

- Usar um projeto Neon com PostgreSQL 17 na região `aws-us-east-1`, a mesma das funções da Vercel. O banco suspende após cinco minutos sem uso e volta sozinho na consulta seguinte.
- Apontar `DATABASE_URL` para o endereço agrupado, com `-pooler` no host, e `DIRECT_URL` para o endereço direto. Na Vercel, `src/lib/database.ts` acrescenta `connection_limit=5` e `connect_timeout=15` ao endereço agrupado quando esses parâmetros não existem.
- Desligar o Supabase Auth, retirando as variáveis `NEXT_PUBLIC_SUPABASE_*`. O código permanece. O acesso público por senha depende de SMTP configurado.
- Manter o RLS e os `REVOKE` nas migrations. Eles são inofensivos no Neon e protegem o banco se uma API direta for habilitada.

## Limites do plano gratuito

O plano inclui 100 CU-horas por mês e 1 GB por projeto. O menor banco ligado o mês inteiro consome cerca de 180 CU-horas. Ao esgotar a cota, o banco para até o período seguinte ou até o upgrade. Monitores e agendadores que consultam o banco, inclusive `/api/health/`, devem usar intervalos de pelo menos 30 minutos enquanto esse plano estiver em uso. Não há cópia agendada: mantenha um `pg_dump` periódico, criptografado e fora do Neon.

## Conferência antes da troca

1. Restaurar somente o esquema `public`, com `--no-owner` e `--no-acl`, usando a conexão direta.
2. Confirmar 18 migrations em `npx prisma migrate status`, RLS nas tabelas de aplicação e contagens iguais às da origem.
3. Conferir se existem contas públicas vinculadas ao Supabase Auth. Se houver, definir a transição delas antes de desligar o serviço.
4. Atualizar as variáveis de Production, reimplantar e executar `npm run smoke:check`.

O projeto Supabase fica preservado como retorno até a operação estabilizar. Depois que o Neon receber gravações, voltar exige copiar os dados novos.

Referências: [planos do Neon](https://neon.com/docs/introduction/plans), [conexões agrupadas](https://neon.com/docs/connect/connection-pooling) e [migração a partir do Supabase](https://neon.com/docs/import/migrate-from-supabase).
