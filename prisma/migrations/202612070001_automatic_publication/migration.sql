ALTER TABLE "Course" ADD COLUMN "automaticPublicationPaused" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ImportRun"
  ADD COLUMN "itemsPublished" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "itemsPublicationBlocked" INTEGER NOT NULL DEFAULT 0;

UPDATE "Course" AS c SET "automaticPublicationPaused" = true
WHERE c."archivedAt" IS NOT NULL OR c."editorialStatus" IN ('APPROVED', 'OUTDATED', 'ARCHIVED', 'REJECTED')
   OR EXISTS (
     SELECT 1 FROM "CourseChange" AS h
     WHERE h."courseId" = c.id AND h.origin = 'EDITORIAL'
       AND h."changeType" IN ('edit', 'publish', 'batch-revert')
   );
