-- Published snapshots intentionally remain separate from editable drafts.
CREATE INDEX "Course_public_slug" ON "Course" (("publishedData"->>'slug')) WHERE "publishedData" IS NOT NULL AND "archivedAt" IS NULL;
CREATE INDEX "Course_public_modality" ON "Course" (("publishedData"->>'modality')) WHERE "publishedData" IS NOT NULL;
CREATE INDEX "Course_public_institution" ON "Course" (("publishedData"->>'institutionId')) WHERE "publishedData" IS NOT NULL;
CREATE INDEX "Course_public_area" ON "Course" (("publishedData"->>'knowledgeArea')) WHERE "publishedData" IS NOT NULL;
CREATE INDEX "ImportRun_source_started" ON "ImportRun" ("sourceId","startedAt");
CREATE INDEX "Session_expiry" ON "Session" ("expiresAt");
CREATE INDEX "Alert_tokens" ON "Alert" ("verificationTokenHash","unsubscribeTokenHash");
ALTER TABLE "UserReport" ADD CONSTRAINT "UserReport_course_fk" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT;
ALTER TABLE "DuplicateCandidate" ADD CONSTRAINT "Duplicate_first_fk" FOREIGN KEY ("firstCourseId") REFERENCES "Course"("id") ON DELETE RESTRICT;
ALTER TABLE "DuplicateCandidate" ADD CONSTRAINT "Duplicate_second_fk" FOREIGN KEY ("secondCourseId") REFERENCES "Course"("id") ON DELETE RESTRICT;
ALTER TABLE "CourseChange" ADD CONSTRAINT "CourseChange_run_fk" FOREIGN KEY ("importRunId") REFERENCES "ImportRun"("id") ON DELETE RESTRICT;
