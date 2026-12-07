import { isDeepStrictEqual } from "node:util";
import { Prisma, type Course } from "@prisma/client";
import type { NormalizedCourse, ValidationResult } from "../../connectors/core";
import { validateNormalized } from "../../connectors/core";
import { AppError, digest } from "../../lib/security";
import { readPublishedSnapshot } from "../courses/presentation";
import { validOfficialUrl } from "../courses/rules";
import { duplicateScore, type DuplicateCourse } from "../duplicates/rules";

export const courseJson = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

// A coleta fornece uma observação completa; campos opcionais ausentes
// não herdam valores de uma observação anterior.
const defaults = {
  summary: "", description: "", courseType: "Livre", languageCode: null,
  offeringInstitutionId: null, certifyingInstitutionId: null, modality: null,
  free: null, registrationStatus: "UNCONFIRMED", registrationStart: null,
  registrationEnd: null, courseStart: null, courseEnd: null,
  continuousEnrollment: false, workloadHours: null, vacancies: null,
  targetAudience: null, minimumEducation: null, admissionMethod: "UNKNOWN",
  admissionAssessment: null, lottery: false, courseAssessmentType: "UNKNOWN",
  certificate: null, certificateFree: null, certificateRequirements: null,
  prerequisites: null, accessibilityInfo: null, stateCode: null, city: null,
  officialUrl: null, canonicalUrl: null, evidenceExcerpt: null,
  evidenceLocation: null, verifiedAt: null, demo: false, confidenceScore: 0,
} as const;
const dateFields = ["registrationStart", "registrationEnd", "courseStart", "courseEnd", "verifiedAt"] as const;

function asValidDate(value: string | Date | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

type PublishedOffer = DuplicateCourse & { id: string; slug: string; demo: boolean };
export type PublicationProjection = {
  published: Map<string, PublishedOffer>;
  slugs: Set<string>;
};

function publishedOffer(course: Pick<Course, "publishedData" | "externalId">): PublishedOffer | null {
  const data = readPublishedSnapshot(course.publishedData);
  if (!data) return null;
  const raw = course.publishedData as Prisma.JsonObject;
  return {
    ...data,
    externalId: course.externalId,
    canonicalUrl: typeof raw.canonicalUrl === "string" ? raw.canonicalUrl : null,
    languageCode: typeof raw.languageCode === "string" ? raw.languageCode : null,
    courseStart: data.courseStart ? new Date(data.courseStart) : null,
    registrationEnd: data.registrationEnd ? new Date(data.registrationEnd) : null,
  };
}

async function findDuplicates(
  tx: Prisma.TransactionClient,
  offer: PublishedOffer,
  projectedOffers: Map<string, PublishedOffer>,
) {
  const matches: Prisma.CourseWhereInput[] = [
    { publishedData: { path: ["institutionId"], equals: offer.institutionId } },
  ];
  if (offer.officialUrl)
    matches.push({ publishedData: { path: ["officialUrl"], equals: offer.officialUrl } });
  if (offer.canonicalUrl)
    matches.push({ publishedData: { path: ["canonicalUrl"], equals: offer.canonicalUrl } });
  const courses = await tx.course.findMany({
    where: { id: { not: offer.id }, archivedAt: null, OR: matches },
    select: { id: true, externalId: true, publishedData: true },
  });
  const dismissed = await tx.duplicateCandidate.findMany({
    where: {
      status: "DISMISSED",
      OR: [{ firstCourseId: offer.id }, { secondCourseId: offer.id }],
    },
    select: { firstCourseId: true, secondCourseId: true },
  });
  const exceptions = new Set(dismissed.map((pair) =>
    pair.firstCourseId === offer.id ? pair.secondCourseId : pair.firstCourseId,
  ));
  const candidates = [
    ...courses.filter(({ id }) => !projectedOffers.has(id)).map(publishedOffer),
    ...projectedOffers.values(),
  ];
  return candidates.flatMap((other) => {
    if (!other || other.id === offer.id || other.demo !== offer.demo || exceptions.has(other.id) ||
      (other.sourceId === offer.sourceId && other.externalId === offer.externalId))
      return [];
    const match = duplicateScore(offer, other);
    return match.score >= 70 ? [{ id: other.id, ...match }] : [];
  });
}

export async function applyAutomaticPublication({
  tx, before, normalized, validation, externalId, runId, actorId, sourceId,
  dryRun, projection,
}: {
  tx: Prisma.TransactionClient;
  before: Course | null;
  normalized: NormalizedCourse;
  validation: ValidationResult;
  externalId: string;
  runId: string;
  actorId: string;
  sourceId: string;
  dryRun: boolean;
  projection: PublicationProjection;
}) {
  if (before?.automaticPublicationPaused)
    return { changed: false, published: false, reasons: ["Publicação automática pausada pela equipe editorial."] };

  const { slug: sourceSlug } = normalized;
  let slug = before?.slug ?? sourceSlug;
  if (!before) {
    const collision = async () => projection.slugs.has(slug) ||
      await tx.course.findUnique({ where: { slug }, select: { id: true } });
    if (await collision()) {
      slug = `${sourceSlug}-${digest(JSON.stringify([sourceId, externalId])).slice(0, 12)}`;
      if (await collision())
        throw new AppError(409, "Conflito no identificador público. Verifique a fonte.");
    }
    if (dryRun) projection.slugs.add(slug);
  }

  const fields = Object.fromEntries(Object.keys(defaults)
    .map((key) => [key, normalized[key as keyof typeof defaults]])
    .filter(([, value]) => value !== undefined)) as Partial<Pick<NormalizedCourse, keyof typeof defaults>>;
  const data = {
    ...defaults,
    ...fields,
    title: normalized.title,
    institutionId: normalized.institutionId,
    knowledgeArea: normalized.knowledgeArea,
    collectedAt: asValidDate(normalized.collectedAt) ?? new Date(),
    contentHash: normalized.contentHash,
    slug,
    sourceId,
    externalId,
    editorialStatus: before?.publishedData ? "PUBLISHED" as const : "IMPORTED" as const,
  };
  const warnings = validateNormalized(data).warnings;
  if (!validation.valid) warnings.push(...validation.warnings);
  if (!validation.valid && !validation.warnings.length) warnings.push("O conector rejeitou a oferta.");
  if (!data.demo && !validOfficialUrl(data.evidenceLocation ?? null))
    warnings.push("Informe a URL HTTPS da evidência oficial.");
  if ((data.continuousEnrollment && (data.registrationEnd || data.registrationStatus === "CLOSED")) ||
      (data.registrationStatus === "CONTINUOUS" && !data.continuousEnrollment))
    warnings.push("Prazo e indicação de fluxo contínuo divergentes.");

  // O bloqueio guarda o motivo, mesmo quando um valor inválido não pode
  // ser representado na coluna correspondente do banco.
  const dates = Object.fromEntries(dateFields.map((field) => [field, asValidDate(data[field])]));
  const workloadHours = data.workloadHours;
  const serializableData = {
    ...data,
    ...dates,
    workloadHours: workloadHours != null && Number.isInteger(workloadHours) &&
      workloadHours >= 1 && workloadHours <= 10000 ? workloadHours : null,
  };
  const id = before?.id ?? `preview:${sourceId}:${externalId}`;
  const version = (before?.version ?? 0) + 1;
  const draft = {
    ...serializableData,
    id,
    version,
    editorialStatus: "PUBLISHED",
    publishedData: undefined,
    warnings: undefined,
  };
  const proposed = courseJson(draft) as Prisma.JsonObject;
  const offer = !warnings.length
    ? publishedOffer({ publishedData: proposed, externalId })
    : null;
  if (!warnings.length && !offer) warnings.push("A versão é incompatível com o catálogo.");
  const duplicates = offer ? await findDuplicates(tx, offer, projection.published) : [];
  if (duplicates.length) warnings.push("Possível duplicata de oferta publicada.");
  const reasons = [...new Set(warnings)];
  const current = readPublishedSnapshot(before?.publishedData);
  const next = readPublishedSnapshot(proposed);
  const currentRaw = before?.publishedData as Prisma.JsonObject | null | undefined;
  const matchingKeys = ["canonicalUrl", "languageCode", "offeringInstitutionId", "certifyingInstitutionId"];
  const published = reasons.length === 0 && (
    !current || before?.archivedAt != null ||
    matchingKeys.some((key) => (currentRaw?.[key] ?? null) !== (proposed[key] ?? null)) ||
    !isDeepStrictEqual({ ...current, verifiedAt: null }, { ...next, verifiedAt: null })
  );
  const writeData = {
    ...serializableData,
    editorialStatus: published ? "PUBLISHED" as const : data.editorialStatus,
    warnings: [...new Set([...validation.warnings, ...reasons])],
  };
  const draftChanged = !before || Object.entries(writeData).some(([key, value]) => {
    if (value === undefined || ["collectedAt", "verifiedAt", "contentHash"].includes(key))
      return false;
    const previous = before[key as keyof Course];
    return !isDeepStrictEqual(previous instanceof Date ? previous.toISOString() : previous,
      value instanceof Date ? value.toISOString() : value);
  });
  const changed = published || draftChanged;
  if (dryRun) {
    if (published && offer) projection.published.set(offer.id, offer);
    return { changed, published, reasons };
  }

  let savedId: string;
  if (before && !changed) {
    savedId = before.id;
  } else if (before) {
    const result = await tx.course.updateMany({
      where: { id: before.id, version: before.version },
      data: { ...writeData, version: { increment: 1 } },
    });
    if (!result.count)
      throw new AppError(409, "O curso foi editado durante a importação. Repita a coleta.");
    savedId = before.id;
  } else {
    const course = await tx.course.create({ data: writeData, select: { id: true } });
    savedId = course.id;
  }
  const snapshot = { ...proposed, id: savedId } as Prisma.InputJsonObject;
  if (published)
    await tx.course.update({
      where: { id: savedId },
      data: { publishedData: snapshot, publishedAt: new Date(), archivedAt: null },
    });
  const pairs = duplicates.map(({ id: otherId, score, reasons: signals }) => {
    const [firstCourseId, secondCourseId] = [savedId, otherId].sort();
    return { firstCourseId, secondCourseId, score, reasons: signals };
  });
  if (pairs.length) await tx.duplicateCandidate.createMany({ data: pairs, skipDuplicates: true });
  if (!changed) return { changed, published, reasons };
  await tx.courseChange.create({
    data: {
      courseId: savedId,
      importRunId: runId,
      changedByUserId: actorId,
      origin: "IMPORT",
      changeType: published ? "AUTO_PUBLISHED" : reasons.length ? "AUTO_BLOCKED" : "AUTO_UPDATED",
      beforeData: before ? courseJson(before) : Prisma.JsonNull,
      afterData: published ? snapshot : courseJson({ ...writeData, id: savedId, version }),
      reason: reasons.join("; ") || (published
        ? "Oferta verificada e publicada pela coleta"
        : "Coleta atualizou dados sem mudar a versão pública"),
    },
  });
  return { changed, published, reasons };
}
