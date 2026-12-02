BEGIN;

ALTER TABLE "Source" ADD COLUMN "platformName" TEXT;
ALTER TABLE "Course"
    ADD COLUMN "offeringInstitutionId" TEXT,
    ADD COLUMN "certifyingInstitutionId" TEXT,
    ADD COLUMN "languageCode" TEXT,
    ADD COLUMN "reviewEvidence" JSONB NOT NULL DEFAULT '[]',
    ADD CONSTRAINT "Course_reviewEvidence_array" CHECK (jsonb_typeof("reviewEvidence") = 'array'),
    ADD CONSTRAINT "Course_offeringInstitutionId_fkey" FOREIGN KEY ("offeringInstitutionId")
        REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Course_certifyingInstitutionId_fkey" FOREIGN KEY ("certifyingInstitutionId")
        REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "Course_offeringInstitutionId_editorialStatus_idx"
    ON "Course"("offeringInstitutionId", "editorialStatus");
CREATE INDEX "Course_certifyingInstitutionId_editorialStatus_idx"
    ON "Course"("certifyingInstitutionId", "editorialStatus");

UPDATE "Source" SET "platformName" = 'Escola Virtual Gov'
WHERE "key" = 'evg-catalog-file';
UPDATE "Source" SET "platformName" = 'Cursos MOOC do Centro Paula Souza'
WHERE "key" = 'cps-mooc';

INSERT INTO "Institution" ("id", "name", "slug", "acronym", "publicSphere", "officialUrl", "updatedAt")
VALUES ('tcu-federal-institution', 'Tribunal de Contas da União', 'tribunal-de-contas-da-uniao', 'TCU', 'FEDERAL', 'https://portal.tcu.gov.br/', CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

COMMIT;
