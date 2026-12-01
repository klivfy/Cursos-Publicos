BEGIN;

-- CreateEnum
CREATE TYPE "PublicAccountContactChannel" AS ENUM ('EMAIL', 'PHONE');

-- CreateEnum
CREATE TYPE "PublicAccountPrivacyKind" AS ENUM ('EXPORT', 'DELETE');

-- AlterTable
ALTER TABLE "PublicAccount" ADD COLUMN     "alertPreferences" JSONB;

-- AlterTable
ALTER TABLE "PublicAccountSession" ADD COLUMN     "id" UUID NOT NULL DEFAULT gen_random_uuid(),
ADD COLUMN     "providerGrantHash" CHAR(64);

-- CreateTable
CREATE TABLE "PublicAccountProviderGrant" (
    "sessionHash" CHAR(64) NOT NULL,
    "accountId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicAccountProviderGrant_pkey" PRIMARY KEY ("sessionHash")
);

-- CreateTable
CREATE TABLE "PublicAccountContactChange" (
    "accountId" TEXT NOT NULL,
    "sessionId" UUID NOT NULL,
    "channel" "PublicAccountContactChannel" NOT NULL,
    "destination" VARCHAR(254) NOT NULL,
    "challengeHash" CHAR(64),
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicAccountContactChange_pkey" PRIMARY KEY ("accountId")
);

-- CreateTable
CREATE TABLE "PublicAccountPrivacyRequest" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "kind" "PublicAccountPrivacyKind" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicAccountPrivacyRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PublicAccountProviderGrant_accountId_idx" ON "PublicAccountProviderGrant"("accountId");

-- CreateIndex
CREATE INDEX "PublicAccountProviderGrant_expiresAt_idx" ON "PublicAccountProviderGrant"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PublicAccountContactChange_sessionId_key" ON "PublicAccountContactChange"("sessionId");

-- CreateIndex
CREATE INDEX "PublicAccountContactChange_expiresAt_idx" ON "PublicAccountContactChange"("expiresAt");

-- CreateIndex
CREATE INDEX "PublicAccountPrivacyRequest_createdAt_idx" ON "PublicAccountPrivacyRequest"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PublicAccountPrivacyRequest_accountId_kind_key" ON "PublicAccountPrivacyRequest"("accountId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "PublicAccountSession_id_key" ON "PublicAccountSession"("id");

-- AddForeignKey
ALTER TABLE "PublicAccountProviderGrant" ADD CONSTRAINT "PublicAccountProviderGrant_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PublicAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicAccountContactChange" ADD CONSTRAINT "PublicAccountContactChange_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PublicAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicAccountContactChange" ADD CONSTRAINT "PublicAccountContactChange_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PublicAccountSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PublicAccountPrivacyRequest" ADD CONSTRAINT "PublicAccountPrivacyRequest_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PublicAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PublicAccountProviderGrant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PublicAccountContactChange" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PublicAccountPrivacyRequest" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "PublicAccountProviderGrant", "PublicAccountContactChange", "PublicAccountPrivacyRequest" FROM PUBLIC;
DO $$
DECLARE api_role name;
BEGIN
  FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
  LOOP
    EXECUTE format('REVOKE ALL ON "PublicAccountProviderGrant", "PublicAccountContactChange", "PublicAccountPrivacyRequest" FROM %I', api_role);
  END LOOP;
END $$;

COMMIT;
