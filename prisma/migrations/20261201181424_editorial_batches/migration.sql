BEGIN;

-- CreateEnum
CREATE TYPE "EditorialBatchAction" AS ENUM ('APPROVE', 'PUBLISH', 'REVERT');

-- CreateEnum
CREATE TYPE "EditorialBatchStatus" AS ENUM ('PREVIEW', 'QUEUED', 'RUNNING', 'SUCCEEDED', 'PARTIAL', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EditorialBatchItemStatus" AS ENUM ('PENDING', 'BLOCKED', 'SUCCEEDED', 'CONFLICT', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "EditorialBatch" (
    "id" TEXT NOT NULL,
    "action" "EditorialBatchAction" NOT NULL,
    "status" "EditorialBatchStatus" NOT NULL DEFAULT 'PREVIEW',
    "requestedById" TEXT NOT NULL,
    "selection" JSONB NOT NULL,
    "originalBatchId" TEXT,
    "reason" TEXT,
    "stopReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseToken" TEXT,
    "leaseUntil" TIMESTAMP(3),

    CONSTRAINT "EditorialBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EditorialBatchItem" (
    "batchId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "expectedVersion" INTEGER NOT NULL,
    "status" "EditorialBatchItemStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issues" JSONB NOT NULL DEFAULT '[]',
    "resultVersion" INTEGER,
    "previousState" JSONB,

    CONSTRAINT "EditorialBatchItem_pkey" PRIMARY KEY ("batchId","courseId")
);

-- CreateIndex
CREATE INDEX "EditorialBatch_status_availableAt_id_idx" ON "EditorialBatch"("status", "availableAt", "id");

-- CreateIndex
CREATE INDEX "EditorialBatch_status_leaseUntil_id_idx" ON "EditorialBatch"("status", "leaseUntil", "id");

-- CreateIndex
CREATE INDEX "EditorialBatch_requestedById_createdAt_idx" ON "EditorialBatch"("requestedById", "createdAt");

-- CreateIndex
CREATE INDEX "EditorialBatch_originalBatchId_idx" ON "EditorialBatch"("originalBatchId");

-- CreateIndex
CREATE INDEX "EditorialBatchItem_batchId_status_availableAt_courseId_idx" ON "EditorialBatchItem"("batchId", "status", "availableAt", "courseId");

-- CreateIndex
CREATE INDEX "EditorialBatchItem_courseId_idx" ON "EditorialBatchItem"("courseId");

-- AddForeignKey
ALTER TABLE "EditorialBatch" ADD CONSTRAINT "EditorialBatch_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "AdministrativeUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditorialBatch" ADD CONSTRAINT "EditorialBatch_originalBatchId_fkey" FOREIGN KEY ("originalBatchId") REFERENCES "EditorialBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditorialBatchItem" ADD CONSTRAINT "EditorialBatchItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "EditorialBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EditorialBatchItem" ADD CONSTRAINT "EditorialBatchItem_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EditorialBatch"
    ADD CONSTRAINT "EditorialBatch_lease" CHECK (
      (status = 'RUNNING' AND "leaseToken" IS NOT NULL AND "leaseUntil" IS NOT NULL) OR
      (status <> 'RUNNING' AND "leaseToken" IS NULL AND "leaseUntil" IS NULL)
    ),
    ADD CONSTRAINT "EditorialBatch_original" CHECK (
      (action = 'REVERT') = ("originalBatchId" IS NOT NULL)
    );
ALTER TABLE "EditorialBatchItem"
    ADD CONSTRAINT "EditorialBatchItem_versions" CHECK (
      "expectedVersion" > 0 AND ("resultVersion" IS NULL OR "resultVersion" > "expectedVersion")
    ),
    ADD CONSTRAINT "EditorialBatchItem_attempts" CHECK (attempts >= 0),
    ADD CONSTRAINT "EditorialBatchItem_issues_array" CHECK (jsonb_typeof(issues) = 'array');

ALTER TABLE "EditorialBatch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EditorialBatchItem" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "EditorialBatch", "EditorialBatchItem" FROM PUBLIC;
DO $$
DECLARE api_role name;
BEGIN
    FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
    LOOP
        EXECUTE format('REVOKE ALL ON "EditorialBatch", "EditorialBatchItem" FROM %I', api_role);
    END LOOP;
END $$;

COMMIT;
