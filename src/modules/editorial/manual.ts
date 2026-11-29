import { Prisma } from "@prisma/client";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError, digest } from "../../lib/security";
import { recordAudit } from "../audit/service";
import { validOfficialUrl } from "../courses/rules";
import { manualReviewSourceWhere } from "../sources/service";

export const manualDraftSchema = z
  .object({
    sourceId: z.string().min(1).max(150),
    externalId: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(100),
    title: z.string().trim().min(3).max(250),
    knowledgeArea: z.string().trim().min(1).max(150),
    officialUrl: z.string().trim().max(500).refine(validOfficialUrl),
    observation: z.string().trim().min(1).max(1500),
  })
  .strict();

export async function createManualDraft(actorId: string, input: unknown) {
  const draft = manualDraftSchema.parse(input);
  try {
    return await database().$transaction(async (tx) => {
      const actor = await tx.administrativeUser.findUnique({
        where: { id: actorId },
      });
      if (!actor?.active) throw new AppError(403, "Acesso negado.");
      const source = await tx.source.findFirst({
        where: { ...manualReviewSourceWhere, id: draft.sourceId },
      });
      if (!source?.institutionId || !source.baseUrl)
        throw new AppError(
          422,
          "Selecione uma fonte ativa para registro editorial.",
        );
      if (new URL(draft.officialUrl).origin !== new URL(source.baseUrl).origin)
        throw new AppError(
          422,
          "Use uma URL do portal oficial da fonte selecionada.",
        );

      const { observation, ...fields } = draft;
      const original = {
        title: fields.title,
        externalId: fields.externalId,
        url: fields.officialUrl,
        observation,
      };
      const contentHash = digest(JSON.stringify(original));
      const course = await tx.course.create({
        data: {
          ...fields,
          institutionId: source.institutionId,
          slug: source.key + "-" + fields.externalId,
          contentHash,
          editorialStatus: "IN_REVIEW",
        },
      });
      await tx.rawSourceRecord.create({
        data: {
          sourceId: source.id,
          externalId: course.externalId,
          contentHash,
          rawData: original,
          originalUrl: course.officialUrl,
          processingStatus: "IN_REVIEW",
        },
      });
      await tx.courseChange.create({
        data: {
          courseId: course.id,
          changedByUserId: actor.id,
          origin: "EDITORIAL",
          changeType: "CREATED",
          beforeData: Prisma.JsonNull,
          afterData: {
            ...fields,
            slug: course.slug,
            editorialStatus: course.editorialStatus,
          },
          reason: "Registro manual enviado para revisão.",
        },
      });
      await recordAudit(tx, {
        actorUserId: actor.id,
        action: "COURSE_CREATED",
        entityType: "Course",
        entityId: course.id,
        metadata: { sourceId: source.id },
      });
      return { id: course.id, slug: course.slug };
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new AppError(
        409,
        "Já existe um curso com esse identificador. Abra o registro existente para revisar.",
      );
    throw error;
  }
}
