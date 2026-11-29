BEGIN;

-- CreateTable
CREATE TABLE "PublicAccountFavorite" (
    "accountId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicAccountFavorite_pkey" PRIMARY KEY ("accountId","courseId")
);

-- CreateIndex
CREATE INDEX "PublicAccountFavorite_courseId_idx" ON "PublicAccountFavorite"("courseId");

-- AddForeignKey
ALTER TABLE "PublicAccountFavorite" ADD CONSTRAINT "PublicAccountFavorite_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PublicAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicAccountFavorite" ADD CONSTRAINT "PublicAccountFavorite_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PublicAccountFavorite" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "PublicAccountFavorite" FROM PUBLIC;
DO $$
DECLARE
    api_role name;
BEGIN
    FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
    LOOP
        EXECUTE format('REVOKE ALL ON "PublicAccountFavorite" FROM %I', api_role);
    END LOOP;
END $$;

COMMIT;
