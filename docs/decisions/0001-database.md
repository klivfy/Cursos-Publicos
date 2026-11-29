# ADR 0001 — PostgreSQL e snapshots
Status: adotado.
Preservar Next.js e adotar Prisma/PostgreSQL 16. Rascunho e snapshot público no mesmo registro simplificam a transação e evitam sobrescrita pública por importação.
Consequência: filtros públicos usam SQL parametrizado em JSONB e índices de expressão. Migrações SQL são a fonte de verdade para esses índices; não usar db push em produção.
Busca normaliza acentos portugueses com translate/lower; não exige unaccent. Busca textual ampla requer avaliação de desempenho antes de crescer além do MVP.
