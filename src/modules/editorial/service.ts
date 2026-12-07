import { Prisma, Role } from "@prisma/client";
import { recordAudit } from "../audit/service";
import { AppError } from "../../lib/security";
import { z } from "zod";
import { database } from "../../lib/database";
import { publicationIssues, type Eligibility } from "../courses/rules";
import { readPublishedSnapshot } from "../courses/presentation";
import { evidenceAfterEdit, reviewEvidenceSchema } from "./evidence";
export const editable = z
  .object({
    workloadHours: z.number().int().min(1).max(10000).nullable().optional(),
    certificate: z.boolean().nullable().optional(),
    certificateFree: z.boolean().nullable().optional(),
    offeringInstitutionId: z.string().min(1).max(150).nullable().optional(),
    certifyingInstitutionId: z.string().min(1).max(150).nullable().optional(),
    languageCode: z.enum(["pt", "es", "en"]).nullable().optional(),
    reviewEvidence: reviewEvidenceSchema.optional(),
    certificateRequirements: z.string().max(1500).nullable().optional(),
    targetAudience: z.string().max(1500).nullable().optional(),
    minimumEducation: z.string().max(300).nullable().optional(),
    prerequisites: z.string().max(1500).nullable().optional(),
    accessibilityInfo: z.string().max(1500).nullable().optional(),
    knowledgeArea: z.string().min(1).max(150).optional(),
    city: z.string().max(150).nullable().optional(),
    stateCode: z.string().max(30).nullable().optional(),
    courseAssessmentType: z.string().min(1).max(100).optional(),
    registrationStart: z
      .string()
      .datetime()
      .transform((v) => new Date(v))
      .nullable()
      .optional(),
    courseStart: z
      .string()
      .datetime()
      .transform((v) => new Date(v))
      .nullable()
      .optional(),
    courseEnd: z
      .string()
      .datetime()
      .transform((v) => new Date(v))
      .nullable()
      .optional(),
    title: z.string().trim().min(3).max(250).optional(),
    summary: z.string().max(3000).optional(),
    officialUrl: z.url().startsWith("https://").nullable().optional(),
    free: z.boolean().nullable().optional(),
    description: z.string().max(6000).optional(),
    evidenceLocation: z.string().max(500).optional(),
    registrationEnd: z
      .string()
      .datetime()
      .transform((v) => new Date(v))
      .nullable()
      .optional(),
    verifiedAt: z
      .string()
      .datetime()
      .transform((v) => new Date(v))
      .nullable()
      .optional(),
    continuousEnrollment: z.boolean().optional(),
    registrationStatus: z
      .enum([
        "UPCOMING",
        "OPEN",
        "CLOSING_SOON",
        "CONTINUOUS",
        "WAITLIST",
        "CLOSED",
        "SUSPENDED",
        "UNCONFIRMED",
      ])
      .optional(),
    admissionMethod: z
      .enum([
        "NONE",
        "FIRST_COME",
        "LOTTERY",
        "ENTRANCE_EXAM",
        "TEST",
        "CURRICULUM_REVIEW",
        "INTERVIEW",
        "OTHER",
        "UNKNOWN",
      ])
      .optional(),
    admissionAssessment: z.boolean().nullable().optional(),
    lottery: z.boolean().optional(),
    evidenceExcerpt: z.string().trim().min(1).max(1500).nullable().optional(),
    modality: z.enum(["ONLINE", "IN_PERSON", "HYBRID"]).nullable().optional(),
  })
  .strict();
const transitionActions = [
  "edit", "review", "approve", "publish", "archive", "reject", "outdated", "discard", "resume-automatic", "close-registration", "revert-automatic",
] as const;
const pausesAutomatic = ["edit", "approve", "publish", "archive", "reject", "outdated", "close-registration", "revert-automatic"];
type TransitionAction = (typeof transitionActions)[number];
const automaticChanges = ["AUTO_PUBLISHED", "AUTO_WITHDRAWN"];
const snapshotVersion = z.object({ version: z.number().int().positive() });
const previousPublication = z.object({
  publishedData: z.custom<Prisma.InputJsonObject>((data) => !!readPublishedSnapshot(data)).nullable(),
  publishedAt: z.iso.datetime().nullable(),
  archivedAt: z.iso.datetime().nullable(),
});

export function isCurrentAutomaticChange(
  change: { changeType: string; afterData: unknown } | undefined | null,
  version: number,
) {
  if (!change || !automaticChanges.includes(change.changeType)) return false;
  return snapshotVersion.safeParse(change.afterData).data?.version === version;
}

export function editorialDecisionIssues(course: Eligibility, action: "approve" | "publish") {
  if (action === "approve" && !["IN_REVIEW", "OUTDATED", "APPROVED"].includes(course.editorialStatus))
    return [{ field: "editorialStatus", message: "Envie o curso para revisão antes de aprovar." }];
  if (action === "publish" && !["APPROVED", "PUBLISHED"].includes(course.editorialStatus))
    return [{ field: "editorialStatus", message: "Aprovação editorial necessária" }];
  return publicationIssues(course, { requireApproval: false });
}

export async function transition(
  userId: string,
  courseId: string,
  version: number,
  action: TransitionAction,
  input: unknown = {},
  reason = "",
) {
  return database().$transaction((tx) =>
    transitionInTransaction(tx, userId, courseId, version, action, input, reason),
  );
}

export async function transitionInTransaction(
  tx: Prisma.TransactionClient,
  userId: string,
  courseId: string,
  version: number,
  action: TransitionAction,
  input: unknown = {},
  reason = "",
  batchId?: string,
) {
  z.enum(transitionActions).parse(action);
  z.number().int().positive().parse(version);
  z.string().trim().min(1).max(500).parse(reason);
  let patch = editable.parse(input);
  if (!reason.trim()) throw Error("Justificativa obrigatória");
  const actor = await tx.administrativeUser.findUnique({
    where: { id: userId },
  });
  if (!actor?.active) throw new AppError(403, "Acesso negado");
  if (["resume-automatic", "revert-automatic"].includes(action) && actor.role !== Role.ADMIN)
    throw new AppError(403, "Somente administradores podem reverter ou retomar a publicação automática.");
  if (
    [
      "approve",
      "publish",
      "archive",
      "reject",
      "outdated",
      "discard",
      "close-registration",
    ].includes(action) &&
    actor.role === Role.OPERATOR
  )
    throw new AppError(403, "Permissão insuficiente");
  const before = await tx.course.findUniqueOrThrow({
    where: { id: courseId },
  });
  if (before.version !== version)
    throw new AppError(409, "Conflito de versão. Recarregue o curso.");
  if (action === "resume-automatic" && !before.automaticPublicationPaused)
    throw new AppError(409, "A publicação automática já está liberada.");
  const closeRegistration = action === "close-registration";
  const closedFields = { registrationStatus: "CLOSED", continuousEnrollment: false } as const;
  const now = new Date();
  let closedSnapshot: Prisma.InputJsonObject | undefined;
  if (closeRegistration) {
    const published = readPublishedSnapshot(before.publishedData);
    if (!published || before.archivedAt)
      throw new AppError(409, "O curso já está fora do catálogo.");
    closedSnapshot = {
      ...before.publishedData as Prisma.JsonObject,
      ...closedFields,
      registrationEnd: published.registrationEnd && new Date(published.registrationEnd) <= now
        ? published.registrationEnd : null,
      version: version + 1,
    } as Prisma.InputJsonObject;
    patch = { ...closedFields, registrationEnd: before.registrationEnd && before.registrationEnd <= now
      ? before.registrationEnd : null };
  }
  let restored: { publishedData: Prisma.InputJsonObject | typeof Prisma.DbNull; publishedAt: Date | null; archivedAt: Date | null } | undefined;
  let revertedChangeId: string | undefined;
  if (action === "revert-automatic") {
    const change = await tx.courseChange.findFirst({
      where: { courseId, changeType: { in: automaticChanges } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    if (!change || !isCurrentAutomaticChange(change, version))
      throw new AppError(409, "A alteração automática já foi substituída. Confira o histórico do curso.");
    revertedChangeId = change.id;
    const prior = change.changeType === "AUTO_WITHDRAWN"
      ? { publishedData: change.beforeData, publishedAt: before.publishedAt?.toISOString() ?? null, archivedAt: null }
      : change.beforeData ?? { publishedData: null, publishedAt: null, archivedAt: null };
    const result = previousPublication.safeParse(prior);
    if (!result.success)
      throw new AppError(422, "A versão pública anterior não pode ser restaurada.");
    const { publishedData, publishedAt, archivedAt } = result.data;
    restored = {
      publishedData: publishedData ?? Prisma.DbNull,
      publishedAt: publishedData && publishedAt ? new Date(publishedAt) : null,
      archivedAt: archivedAt ? new Date(archivedAt) : publishedData ? null : now,
    };
  }
  if (action === "discard") {
    const published = before.publishedData;
    if (
      !published ||
      typeof published !== "object" ||
      Array.isArray(published)
    )
      throw new AppError(
        422,
        "Não existe uma publicação anterior para restaurar.",
      );
    patch = editable.parse(
      { offeringInstitutionId: null, certifyingInstitutionId: null, languageCode: null, reviewEvidence: [], ...Object.fromEntries(
        Object.keys(editable.shape)
          .filter((key) => key in published)
          .map((key) => [key, published[key]]),
      ) },
    );
  }
  if (action === "edit") {
    const ids = [...new Set([patch.offeringInstitutionId, patch.certifyingInstitutionId]
      .filter((id): id is string => typeof id === "string"))];
    if (ids.length && await tx.institution.count({ where: { id: { in: ids } } }) !== ids.length)
      throw new AppError(422, "Instituição informada não encontrada.");
    if (patch.reviewEvidence === undefined)
      patch.reviewEvidence = evidenceAfterEdit(before.reviewEvidence, before, patch);
  }
  const next = {
    ...before,
    ...(action === "edit" || action === "discard" || closeRegistration ? patch : {}),
    editorialStatus:
      restored ? (restored.archivedAt ? "ARCHIVED" : "PUBLISHED") :
      action === "resume-automatic" || closeRegistration
        ? before.editorialStatus
        : action === "edit" || action === "review"
        ? "IN_REVIEW"
        : action === "approve"
          ? "APPROVED"
          : action === "publish" || action === "discard"
            ? "PUBLISHED"
            : action === "reject"
              ? "REJECTED"
              : action === "outdated"
                ? "OUTDATED"
                : "ARCHIVED",
  } as typeof before;
  if (action === "approve" || action === "publish") {
    const issues = editorialDecisionIssues(before, action);
    if (issues.length)
      throw new AppError(422, issues.map(({ message }) => message).join(". "));
  }
  const snapshot = JSON.parse(
    JSON.stringify({
      ...next,
      version: version + 1,
      publishedData: undefined,
    }),
  ) as Prisma.InputJsonValue;
  if (action === "publish" && !readPublishedSnapshot(snapshot))
    throw new AppError(422, "A versão do curso não pode ser exibida no catálogo. Revise os campos do rascunho.");
  const updated = await tx.course.updateMany({
    where: { id: courseId, version },
    data: {
      ...(action === "edit" || action === "discard" || closeRegistration ? patch : {}),
      ...(closedSnapshot && { publishedData: closedSnapshot }),
      ...restored,
      editorialStatus: next.editorialStatus,
      ...(action === "resume-automatic"
        ? { automaticPublicationPaused: false }
        : pausesAutomatic.includes(action) ? { automaticPublicationPaused: true } : {}),
      version: { increment: 1 },
      ...(action === "publish"
        ? {
            publishedData: snapshot,
            publishedAt: new Date(),
            archivedAt: null,
          }
        : {}),
      ...(action === "archive" || action === "reject"
        ? { publishedData: Prisma.DbNull, archivedAt: new Date() }
        : {}),
    },
  });
  if (!updated.count) throw new AppError(409, "Conflito de versão");
  await tx.courseChange.create({
    data: {
      courseId,
      changedByUserId: userId,
      origin: "EDITORIAL",
      changeType: action,
      beforeData: JSON.parse(
        JSON.stringify({ ...before, publishedData: undefined }),
      ),
      afterData: snapshot,
      reason,
    },
  });
  await recordAudit(tx, {
    actorUserId: userId,
    action,
    entityType: "Course",
    entityId: courseId,
    metadata: { version: version + 1, ...(batchId && { batchId }), ...(revertedChangeId && { revertedChangeId }) },
  });
  return { id: courseId, version: version + 1, status: next.editorialStatus };
}
