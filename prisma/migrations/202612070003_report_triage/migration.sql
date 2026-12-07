ALTER TABLE "UserReport" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
CREATE INDEX "UserReport_category_createdAt_idx" ON "UserReport" ("category", "createdAt");
CREATE INDEX "UserReport_courseId_createdAt_idx" ON "UserReport" ("courseId", "createdAt");
