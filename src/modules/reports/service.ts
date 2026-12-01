import { adminPageSize, scopeReports, type EditorialScope } from "../editorial/scope";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError } from "../../lib/security";
import { reportsAvailable } from "../privacy/config";
export const reportInput = z
  .object({
    courseId: z.string().min(1).max(100),
    category: z.enum([
      "OUTDATED",
      "BROKEN_LINK",
      "INCORRECT_REQUIREMENT",
      "REGISTRATION_CLOSED",
      "DUPLICATE",
      "OTHER",
    ]),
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
  const course = await database().course.findFirst({
    where: { id: data.courseId, archivedAt: null },
    select: { id: true, publishedData: true },
  });
  if (!course?.publishedData)
    throw new AppError(404, "Curso indisponível para receber relatos.");
  const report = await database().userReport.create({
    data: {
      courseId: course.id,
      category: data.category,
      message: data.message || null,
    },
    select: { id: true },
  });
  return { message: "Relato enviado. Guarde a referência " + report.id + "." };
}
export async function resolveReport(userId: string, input: unknown) {
  const data = z
    .object({
      id: z.string(),
      status: z.enum(["IN_REVIEW", "RESOLVED", "DISMISSED"]),
      note: z.string().trim().max(2000),
    })
    .parse(input);
  return database().$transaction(async (tx) => {
    const actor = await tx.administrativeUser.findUnique({
      where: { id: userId },
    });
    if (!actor?.active) throw new AppError(403, "Acesso negado.");
    const before = await tx.userReport.findUniqueOrThrow({
      where: { id: data.id },
    });
    if (!before.redactedAt && !data.note)
      throw new AppError(422, "Informe a resolução do relato.");
    const updated = await tx.userReport.updateMany({
      where: { id: data.id, redactedAt: before.redactedAt },
      data: {
        status: data.status,
        resolutionNote: before.redactedAt ? null : data.note,
        reviewedByUserId: userId,
        reviewedAt: new Date(),
      },
    });
    if (!updated.count)
      throw new AppError(409, "O relato mudou. Recarregue a página.");
    await tx.auditEvent.create({
      data: {
        actorUserId: userId,
        action: "REPORT_RESOLVED",
        entityType: "UserReport",
        entityId: data.id,
        metadata: { before: before.status, after: data.status },
      },
    });
    return { message: "Relato atualizado." };
  });
}

export async function redactReport(actorId: string, reportId: string) {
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
      select: { redactedAt: true },
    });
    if (!report) throw new AppError(404, "Relato não encontrado.");
    const updated = await tx.userReport.updateMany({
      where: { id, redactedAt: null },
      data: { redactedAt: new Date(), message: null, resolutionNote: null },
    });
    if (updated.count)
      await tx.auditEvent.create({
        data: {
          actorUserId: actor.id,
          action: "REPORT_TEXT_REDACTED",
          entityType: "UserReport",
          entityId: id,
        },
      });
    return { message: "O texto do relato e da resolução foi removido." };
  });
}

export async function listReports(scope: EditorialScope, reference: string, status: string, page: number) {
  const db = database();
  const where = { ...scopeReports(scope), ...(reference && { id: reference }), ...(status && { status }) };
  const [total, rows] = await db.$transaction([
    db.userReport.count({ where }),
    db.userReport.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * adminPageSize, take: adminPageSize,
    }),
  ], { isolationLevel: "RepeatableRead" });
  return { total, rows };
}
