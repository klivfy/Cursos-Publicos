BEGIN;

-- Só o backend (Prisma, papel de conexão do banco) acessa estas tabelas.
-- Em produção o Supabase já habilita RLS em tabelas novas, mas um banco criado
-- apenas por estas migrations ficava sem RLS nelas. ENABLE é idempotente.
ALTER TABLE "AdministrativeUser" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Alert" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Course" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CourseChange" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DuplicateCandidate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ImportRun" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Institution" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RateLimit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RawSourceRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Source" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UserReport" ENABLE ROW LEVEL SECURITY;

-- RLS sem políticas bloqueia leitura e escrita linha a linha, mas TRUNCATE
-- ignora RLS. O Supabase concede todas as permissões a anon, authenticated e
-- service_role em tabelas novas; aqui elas são retiradas, como já foi feito nas
-- tabelas de conta pública.
REVOKE ALL ON "AdministrativeUser", "Alert", "AuditEvent", "Course", "CourseChange",
    "DuplicateCandidate", "ImportRun", "Institution", "RateLimit", "RawSourceRecord",
    "Session", "Source", "UserReport" FROM PUBLIC;
DO $$
DECLARE
    api_role name;
BEGIN
    FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
    LOOP
        EXECUTE format(
            'REVOKE ALL ON "AdministrativeUser", "Alert", "AuditEvent", "Course", "CourseChange", '
            '"DuplicateCandidate", "ImportRun", "Institution", "RateLimit", "RawSourceRecord", '
            '"Session", "Source", "UserReport" FROM %I',
            api_role
        );
        IF to_regclass('public."_prisma_migrations"') IS NOT NULL THEN
            EXECUTE format('REVOKE ALL ON "_prisma_migrations" FROM %I', api_role);
        END IF;
    END LOOP;
END $$;

COMMIT;
