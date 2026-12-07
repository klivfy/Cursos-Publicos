import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { reportCategories } from "../../../public/js/report-categories";
import { database } from "../../lib/database";
import { AppError } from "../../lib/security";
import { reportsAvailable } from "../privacy/config";
import { readPublishedSnapshot } from "../courses/presentation";
import { transitionInTransaction } from "../editorial/service";

export const reportDecisions = [
  "IN_REVIEW", "RESOLVED", "DISMISSED", "EXPIRE_COURSE", "WITHDRAW_COURSE",
] as const;
export const reportCourseActions = {
  EXPIRE_COURSE: "Encerrar inscrições do curso",
  WITHDRAW_COURSE: "Retirar curso do catálogo",
} as const;
export const reportInput = z
  .object({
    courseId: z.string().min(1).max(100),
    category: z.enum(Object.keys(reportCategories)),
    message: z.string().trim().max(500).default(""),
    website: z.string().max(200).default(""),
  })
  .strict();
export async function createReport(input: unknown) {
  if (!reportsAvailable())
    throw new AppError(503, "O recebimento de relatos está indisponível.");
  const data = reportInput.parse(input);
  if (data.website)
    return { message: "Relato enviado. Obrigado pela contribuição." };
  return database().$transaction(async (tx) => {
    // Mantém a ficha publicada durante a gravação, inclusive diante de uma retirada concorrente.
    const [course] = await tx.$queryRaw<{ publishedData: Prisma.JsonValue }[]>`
      SELECT "publishedData" FROM "Course"
      WHERE id = ${data.courseId} AND "archivedAt" IS NULL
        AND "publishedData" IS NOT NULL
      FOR SHARE
    `;
    const snapshot = readPublishedSnapshot(course?.publishedData);
    if (!snapshot || (process.env.APP_ENV === "production" && snapshot.demo))
      throw new AppError(404, "Curso indisponível para receber relatos.");
    const report = await tx.userReport.create({
      data: {
        courseId: data.courseId,
        category: data.category,
        message: data.message || null,
      },
      select: { id: true },
    });
    return {
      reference: report.id,
      message: "Relato enviado. Guarde a referência " + report.id + ".",
    };
  });
}
export async function resolveReport(userId: string, input: unknown) {
  const data = z
    .object({
      id: z.string(),
      status: z.enum(reportDecisions),
      note: z.string().trim().max(2000),
      version: z.number().int().positive().optional(),
      courseVersion: z.number().int().positive().optional(),
    })
    .parse(input);
  return database().$transaction(async (tx) => {
    const actor = await tx.administrativeUser.findUnique({
      where: { id: userId },
    });
    if (!actor?.active) throw new AppError(403, "Acesso negado.");
    const before = await tx.userReport.findUnique({
      where: { id: data.id },
    });
    if (!before) throw new AppError(404, "Relato não encontrado.");
    if (data.version !== undefined && before.version !== data.version)
      throw new AppError(409, "O relato mudou. Recarregue a página.");
    if (!before.redactedAt && !data.note)
      throw new AppError(422, "Informe a resolução do relato.");
    const courseAction = data.status === "EXPIRE_COURSE" || data.status === "WITHDRAW_COURSE"
      ? data.status : undefined;
    const status = courseAction ? "RESOLVED" : data.status;
    if (courseAction && actor.role === "OPERATOR")
      throw new AppError(403, "Somente editores e administradores podem alterar o catálogo a partir do relato.");
    const updated = await tx.userReport.updateMany({
      where: { id: data.id, version: before.version },
      data: {
        status,
        resolutionNote: before.redactedAt ? null : data.note,
        reviewedByUserId: userId,
        reviewedAt: new Date(),
        version: { increment: 1 },
      },
    });
    if (!updated.count)
      throw new AppError(409, "O relato mudou. Recarregue a página.");
    if (courseAction) {
      const course = await tx.course.findUniqueOrThrow({
        where: { id: before.courseId },
        select: { version: true, archivedAt: true, publishedData: true },
      });
      if (course.version !== data.courseVersion)
        throw new AppError(409, "O curso mudou. Recarregue a página.");
      if (course.archivedAt || !readPublishedSnapshot(course.publishedData))
        throw new AppError(409, "O curso já está fora do catálogo.");
      await transitionInTransaction(
        tx, userId, before.courseId, course.version,
        courseAction === "WITHDRAW_COURSE" ? "archive" : "close-registration",
        {}, "Decisão editorial vinculada ao relato " + before.id,
      );
    }
    await tx.auditEvent.create({
      data: {
        actorUserId: userId,
        action: "REPORT_RESOLVED",
        entityType: "UserReport",
        entityId: data.id,
        metadata: { before: before.status, after: status, ...(courseAction && { courseAction, courseId: before.courseId }) },
      },
    });
    return { message: "Relato atualizado." };
  });
}

export async function redactReport(actorId: string, reportId: string, version: number) {
  const id = z
    .string()
    .regex(/^[a-z0-9]{1,100}$/)
    .parse(reportId);
  return database().$transaction(async (tx) => {
    const actor = await tx.administrativeUser.findUnique({
      where: { id: actorId },
    });
    if (!actor?.active || actor.role !== "ADMIN")
      throw new AppError(403, "Somente administradores podem remover o texto.");
    const report = await tx.userReport.findUnique({
      where: { id },
      select: { redactedAt: true, version: true },
    });
    if (!report) throw new AppError(404, "Relato não encontrado.");
    const message = "O texto do relato e da resolução foi removido.";
    if (report.redactedAt) return { message };
    if (report.version !== version)
      throw new AppError(409, "O relato mudou. Recarregue a página.");
    const updated = await tx.userReport.updateMany({
      where: { id, version, redactedAt: null },
      data: { redactedAt: new Date(), message: null, resolutionNote: null, version: { increment: 1 } },
    });
    if (!updated.count)
      throw new AppError(409, "O relato mudou. Recarregue a página.");
    await tx.auditEvent.create({
      data: {
        actorUserId: actor.id,
        action: "REPORT_TEXT_REDACTED",
        entityType: "UserReport",
        entityId: id,
      },
    });
    return { message };
  });
}
