ALTER TABLE "Source"
  ADD COLUMN "collectionLeaseId" TEXT,
  ADD COLUMN "collectionLeaseUntil" TIMESTAMP(3),
  ADD COLUMN "collectionFailures" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lastCompleteCollectionAt" TIMESTAMP(3);
CREATE INDEX "Source_collection_due" ON "Source" ("nextRunAt", "id");

ALTER TABLE "Course" ADD COLUMN "missedCompleteCollections" INTEGER NOT NULL DEFAULT 0;
