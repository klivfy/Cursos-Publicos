-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PublicSphere" AS ENUM ('FEDERAL', 'STATE', 'MUNICIPAL');

-- CreateEnum
CREATE TYPE "Modality" AS ENUM ('ONLINE', 'IN_PERSON', 'HYBRID');

-- CreateEnum
CREATE TYPE "AdmissionMethod" AS ENUM ('NONE', 'FIRST_COME', 'LOTTERY', 'ENTRANCE_EXAM', 'TEST', 'CURRICULUM_REVIEW', 'INTERVIEW', 'OTHER', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('UPCOMING', 'OPEN', 'CLOSING_SOON', 'CONTINUOUS', 'WAITLIST', 'CLOSED', 'SUSPENDED', 'UNCONFIRMED');

-- CreateEnum
CREATE TYPE "EditorialStatus" AS ENUM ('IMPORTED', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'OUTDATED', 'REJECTED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OPERATOR', 'EDITOR', 'ADMIN');

-- CreateTable
CREATE TABLE "Institution" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "acronym" TEXT NOT NULL,
    "publicSphere" "PublicSphere" NOT NULL,
    "stateCode" TEXT,
    "city" TEXT,
    "officialUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Institution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Source" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "institutionId" TEXT,
    "type" TEXT NOT NULL,
    "baseUrl" TEXT,
    "termsUrl" TEXT,
    "robotsUrl" TEXT,
    "publicAccessConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "collectionAllowed" BOOLEAN NOT NULL DEFAULT false,
    "collectionFrequency" INTEGER NOT NULL DEFAULT 86400,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "lastRunAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastErrorAt" TIMESTAMP(3),
    "lastErrorMessage" TEXT,
    "nextRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Course" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "knowledgeArea" TEXT NOT NULL,
    "courseType" TEXT NOT NULL DEFAULT 'Livre',
    "modality" "Modality",
    "free" BOOLEAN,
    "registrationStatus" "RegistrationStatus" NOT NULL DEFAULT 'UNCONFIRMED',
    "registrationStart" TIMESTAMP(3),
    "registrationEnd" TIMESTAMP(3),
    "courseStart" TIMESTAMP(3),
    "courseEnd" TIMESTAMP(3),
    "continuousEnrollment" BOOLEAN NOT NULL DEFAULT false,
    "workloadHours" INTEGER,
    "vacancies" INTEGER,
    "targetAudience" TEXT,
    "minimumEducation" TEXT,
    "admissionMethod" "AdmissionMethod" NOT NULL DEFAULT 'UNKNOWN',
    "admissionAssessment" BOOLEAN,
    "lottery" BOOLEAN NOT NULL DEFAULT false,
    "courseAssessmentType" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "certificate" BOOLEAN,
    "certificateRequirements" TEXT,
    "prerequisites" TEXT,
    "accessibilityInfo" TEXT,
    "stateCode" TEXT,
    "city" TEXT,
    "officialUrl" TEXT,
    "canonicalUrl" TEXT,
    "evidenceExcerpt" TEXT,
    "evidenceLocation" TEXT,
    "confidenceScore" INTEGER NOT NULL DEFAULT 0,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMP(3),
    "editorialStatus" "EditorialStatus" NOT NULL DEFAULT 'IMPORTED',
    "publishedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "demo" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "contentHash" TEXT NOT NULL,
    "publishedData" JSONB,
    "warnings" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RawSourceRecord" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "rawData" JSONB NOT NULL,
    "originalUrl" TEXT,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processingStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RawSourceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportRun" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "connectorVersion" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "itemsFound" INTEGER NOT NULL DEFAULT 0,
    "itemsCreated" INTEGER NOT NULL DEFAULT 0,
    "itemsUpdated" INTEGER NOT NULL DEFAULT 0,
    "itemsUnchanged" INTEGER NOT NULL DEFAULT 0,
    "itemsRejected" INTEGER NOT NULL DEFAULT 0,
    "itemsSentToReview" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "ImportRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseChange" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "importRunId" TEXT,
    "changedByUserId" TEXT,
    "origin" TEXT NOT NULL,
    "changeType" TEXT NOT NULL,
    "beforeData" JSONB NOT NULL,
    "afterData" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DuplicateCandidate" (
    "id" TEXT NOT NULL,
    "firstCourseId" TEXT NOT NULL,
    "secondCourseId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "reasons" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DuplicateCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdministrativeUser" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdministrativeUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "normalizedEmail" TEXT NOT NULL,
    "filters" JSONB NOT NULL,
    "frequency" TEXT NOT NULL,
    "consent" BOOLEAN NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "consentSource" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "verificationTokenHash" TEXT,
    "unsubscribeTokenHash" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "unsubscribedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserReport" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "message" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedByUserId" TEXT,
    "resolutionNote" TEXT,

    CONSTRAINT "UserReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Institution_slug_key" ON "Institution"("slug");

-- CreateIndex
CREATE INDEX "Institution_name_idx" ON "Institution"("name");

-- CreateIndex
CREATE INDEX "Institution_acronym_idx" ON "Institution"("acronym");

-- CreateIndex
CREATE INDEX "Institution_publicSphere_stateCode_idx" ON "Institution"("publicSphere", "stateCode");

-- CreateIndex
CREATE UNIQUE INDEX "Source_key_key" ON "Source"("key");

-- CreateIndex
CREATE UNIQUE INDEX "Course_slug_key" ON "Course"("slug");

-- CreateIndex
CREATE INDEX "Course_editorialStatus_registrationStatus_idx" ON "Course"("editorialStatus", "registrationStatus");

-- CreateIndex
CREATE INDEX "Course_modality_knowledgeArea_idx" ON "Course"("modality", "knowledgeArea");

-- CreateIndex
CREATE INDEX "Course_admissionMethod_certificate_idx" ON "Course"("admissionMethod", "certificate");

-- CreateIndex
CREATE INDEX "Course_stateCode_city_idx" ON "Course"("stateCode", "city");

-- CreateIndex
CREATE INDEX "Course_registrationEnd_idx" ON "Course"("registrationEnd");

-- CreateIndex
CREATE UNIQUE INDEX "Course_sourceId_externalId_key" ON "Course"("sourceId", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "RawSourceRecord_sourceId_externalId_contentHash_key" ON "RawSourceRecord"("sourceId", "externalId", "contentHash");

-- CreateIndex
CREATE INDEX "CourseChange_courseId_createdAt_idx" ON "CourseChange"("courseId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DuplicateCandidate_firstCourseId_secondCourseId_key" ON "DuplicateCandidate"("firstCourseId", "secondCourseId");

-- CreateIndex
CREATE UNIQUE INDEX "AdministrativeUser_email_key" ON "AdministrativeUser"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_normalizedEmail_key" ON "Alert"("normalizedEmail");

-- CreateIndex
CREATE INDEX "UserReport_status_createdAt_idx" ON "UserReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AuditEvent_entityType_entityId_createdAt_idx" ON "AuditEvent"("entityType", "entityId", "createdAt");

-- AddForeignKey
ALTER TABLE "Source" ADD CONSTRAINT "Source_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RawSourceRecord" ADD CONSTRAINT "RawSourceRecord_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportRun" ADD CONSTRAINT "ImportRun_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseChange" ADD CONSTRAINT "CourseChange_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "AdministrativeUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

