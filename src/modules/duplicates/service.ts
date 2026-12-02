import { adminPageSize, scopeDuplicates, type EditorialScope } from "../editorial/scope";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError } from "../../lib/security";
export async function resolveDuplicate(userId: string, input: unknown) {
  const data = z
    .object({
      id: z.string(),
      status: z.enum(["CONFIRMED", "DISMISSED"]),
      reason: z.string().trim().min(1).max(500),
      expectedStatus: z.literal("PENDING").optional(),
    })
    .parse(input);
  return database().$transaction(async (tx) => {
    const actor = await tx.administrativeUser.findUnique({
      where: { id: userId },
    });
    if (!actor?.active || actor.role === "OPERATOR")
      throw new AppError(403, "Requer editor ou administrador.");
    const updated = await tx.duplicateCandidate.updateMany({
      where: { id: data.id, ...(data.expectedStatus && { status: data.expectedStatus }) },
      data: {
        status: data.status,
        reviewedByUserId: userId,
        reviewedAt: new Date(),
      },
    });
    if (!updated.count)
      throw new AppError(409, "A sugestão de duplicata foi alterada. Atualize a revisão.");
    await tx.auditEvent.create({
      data: {
        actorUserId: userId,
        action: "DUPLICATE_RESOLVED",
        entityType: "DuplicateCandidate",
        entityId: data.id,
        metadata: { status: data.status, reason: data.reason },
      },
    });
    return {
      message: "Decisão registrada. Nenhum curso foi excluído ou mesclado.",
    };
  });
}

export async function listDuplicates(scope: EditorialScope, status: string, page: number) {
  const db = database();
  const where = { ...scopeDuplicates(scope), ...(status && { status }) };
  const course = { select: { id: true, title: true, externalId: true, languageCode: true, registrationEnd: true } } as const;
  const [total, rows] = await db.$transaction([
    db.duplicateCandidate.count({ where }),
    db.duplicateCandidate.findMany({
      where,
      select: { id: true, score: true, reasons: true, status: true, firstCourse: course, secondCourse: course },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * adminPageSize, take: adminPageSize,
    }),
  ], { isolationLevel: "RepeatableRead" });
  return { total, rows };
}
