import { z } from "zod";
import { database } from "../../lib/database";
import { AppError } from "../../lib/security";
export async function resolveDuplicate(userId: string, input: unknown) {
  const data = z
    .object({
      id: z.string(),
      status: z.enum(["CONFIRMED", "DISMISSED"]),
      reason: z.string().trim().min(1).max(500),
    })
    .parse(input);
  return database().$transaction(async (tx) => {
    const actor = await tx.administrativeUser.findUnique({
      where: { id: userId },
    });
    if (!actor?.active || actor.role === "OPERATOR")
      throw new AppError(403, "Requer editor ou administrador.");
    await tx.duplicateCandidate.update({
      where: { id: data.id },
      data: {
        status: data.status,
        reviewedByUserId: userId,
        reviewedAt: new Date(),
      },
    });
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

export async function listDuplicates() {
  const rows = await database().duplicateCandidate.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const courses = await database().course.findMany({
    where: {
      id: { in: rows.flatMap((r) => [r.firstCourseId, r.secondCourseId]) },
    },
    select: {
      id: true,
      title: true,
      modality: true,
      institutionId: true,
      registrationEnd: true,
    },
  });
  return { rows, courses };
}
