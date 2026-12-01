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
  "edit", "review", "approve", "publish", "archive", "reject", "outdated", "discard",
] as const;
type TransitionAction = (typeof transitionActions)[number];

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
  if (
    [
      "approve",
      "publish",
      "archive",
      "reject",
      "outdated",
      "discard",
    ].includes(action) &&
    actor.role === Role.OPERATOR
  )
    throw new AppError(403, "Permissão insuficiente");
  const before = await tx.course.findUniqueOrThrow({
    where: { id: courseId },
  });
  if (before.version !== version)
    throw new AppError(409, "Conflito de versão. Recarregue o curso.");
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
    ...(action === "edit" || action === "discard" ? patch : {}),
    editorialStatus:
      action === "edit" || action === "review"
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
      ...(action === "edit" || action === "discard" ? patch : {}),
      editorialStatus: next.editorialStatus,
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
    metadata: { version: version + 1, ...(batchId && { batchId }) },
  });
  return { id: courseId, version: version + 1, status: next.editorialStatus };
}
