BEGIN;

-- CreateEnum
CREATE TYPE "AccountTokenPurpose" AS ENUM ('VERIFY_EMAIL', 'RESET_PASSWORD');

-- CreateTable
CREATE TABLE "PublicAccount" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "displayName" VARCHAR(100),
    "passwordHash" TEXT,
    "emailVerifiedAt" TIMESTAMP(3),
    "disabledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicAccountSession" (
    "tokenHash" CHAR(64) NOT NULL,
    "accountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicAccountSession_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "PublicAccountToken" (
    "tokenHash" CHAR(64) NOT NULL,
    "accountId" TEXT NOT NULL,
    "purpose" "AccountTokenPurpose" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicAccountToken_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateIndex
CREATE UNIQUE INDEX "PublicAccount_email_key" ON "PublicAccount"("email");

-- CreateIndex
CREATE INDEX "PublicAccountSession_accountId_idx" ON "PublicAccountSession"("accountId");

-- CreateIndex
CREATE INDEX "PublicAccountSession_expiresAt_idx" ON "PublicAccountSession"("expiresAt");

-- CreateIndex
CREATE INDEX "PublicAccountToken_expiresAt_idx" ON "PublicAccountToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PublicAccountToken_accountId_purpose_key" ON "PublicAccountToken"("accountId", "purpose");

-- AddForeignKey
ALTER TABLE "PublicAccountSession" ADD CONSTRAINT "PublicAccountSession_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PublicAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicAccountToken" ADD CONSTRAINT "PublicAccountToken_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PublicAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PublicAccount"
    ADD CONSTRAINT "PublicAccount_email_canonical" CHECK (email <> '' AND email = lower(btrim(email)) AND email !~ '[[:space:]]'),
    ADD CONSTRAINT "PublicAccount_verified_credentials" CHECK (("passwordHash" IS NULL) = ("emailVerifiedAt" IS NULL));

ALTER TABLE "PublicAccountSession"
    ADD CONSTRAINT "PublicAccountSession_expiry" CHECK ("expiresAt" > "createdAt"),
    ADD CONSTRAINT "PublicAccountSession_digest" CHECK ("tokenHash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "PublicAccountToken"
    ADD CONSTRAINT "PublicAccountToken_expiry" CHECK ("expiresAt" > "createdAt"),
    ADD CONSTRAINT "PublicAccountToken_digest" CHECK ("tokenHash" ~ '^[0-9a-f]{64}$');

-- Only the trusted application backend manages these records.
ALTER TABLE "PublicAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PublicAccountSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PublicAccountToken" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "PublicAccount", "PublicAccountSession", "PublicAccountToken" FROM PUBLIC;
DO $$
DECLARE
    api_role name;
BEGIN
    FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
    LOOP
        EXECUTE format('REVOKE ALL ON "PublicAccount", "PublicAccountSession", "PublicAccountToken" FROM %I', api_role);
    END LOOP;
END $$;

COMMIT;
