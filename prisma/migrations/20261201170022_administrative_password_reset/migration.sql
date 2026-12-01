BEGIN;

CREATE TABLE "AdministrativePasswordReset" (
    "userId" TEXT NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AdministrativePasswordReset_pkey" PRIMARY KEY ("userId"),
    CONSTRAINT "AdministrativePasswordReset_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "AdministrativeUser"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AdministrativePasswordReset_digest" CHECK ("tokenHash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "AdministrativePasswordReset_expiry" CHECK ("expiresAt" > "createdAt")
);

CREATE UNIQUE INDEX "AdministrativePasswordReset_tokenHash_key"
    ON "AdministrativePasswordReset"("tokenHash");
CREATE INDEX "AdministrativePasswordReset_expiresAt_idx"
    ON "AdministrativePasswordReset"("expiresAt");

ALTER TABLE "AdministrativePasswordReset" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "AdministrativePasswordReset" FROM PUBLIC;
DO $$
DECLARE
    api_role name;
BEGIN
    FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
    LOOP
        EXECUTE format('REVOKE ALL ON "AdministrativePasswordReset" FROM %I', api_role);
    END LOOP;
END $$;

COMMIT;
