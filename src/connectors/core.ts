import type { Prisma, Source } from "@prisma/client";
import { publicationIssues } from "../modules/courses/rules";
export type ConnectorContext = { source: Source; maxItems: number };
export type RawSourceItem = {
  externalId: string;
  data: Prisma.InputJsonValue;
  originalUrl: string | null;
};
export type NormalizedCourse = Prisma.CourseUncheckedCreateInput;
export type ValidationResult = { valid: boolean; warnings: string[] };
export interface CourseSourceConnector {
  sourceKey: string;
  sourceName: string;
  version: string;
  execution?: "LOCAL_FILE";
  metadata?: Prisma.InputJsonObject;
  canRun(
    context: ConnectorContext,
  ): Promise<{ allowed: boolean; reason: string }>;
  collect(context: ConnectorContext): Promise<RawSourceItem[]>;
  normalize(
    item: RawSourceItem,
    context: ConnectorContext,
  ): Promise<NormalizedCourse>;
  validate(course: NormalizedCourse): ValidationResult;
}
export function validateNormalized(c: NormalizedCourse): ValidationResult {
  const warnings = publicationIssues({
    free: c.free ?? null,
    officialUrl: c.officialUrl ?? null,
    institutionId: c.institutionId,
    title: c.title,
    slug: c.slug,
    workloadHours: c.workloadHours,
    modality: c.modality ?? null,
    admissionMethod: c.admissionMethod ?? "UNKNOWN",
    admissionAssessment: c.admissionAssessment ?? null,
    lottery: c.lottery ?? false,
    certificate: c.certificate ?? null,
    certificateFree: c.certificateFree ?? null,
    demo: c.demo ?? false,
    evidenceExcerpt: c.evidenceExcerpt ?? null,
    sourceId: c.sourceId,
    verifiedAt: c.verifiedAt ? new Date(c.verifiedAt) : null,
    editorialStatus: c.editorialStatus ?? "IMPORTED",
    registrationStart: c.registrationStart
      ? new Date(c.registrationStart)
      : null,
    registrationEnd: c.registrationEnd ? new Date(c.registrationEnd) : null,
    courseStart: c.courseStart ? new Date(c.courseStart) : null,
    courseEnd: c.courseEnd ? new Date(c.courseEnd) : null,
  }, { requireApproval: false }).map(({ message }) => message);
  return { valid: warnings.length === 0, warnings };
}
