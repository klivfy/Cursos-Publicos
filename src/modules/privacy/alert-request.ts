import { z } from "zod";
import { database } from "../../lib/database";
import { AppError } from "../../lib/security";
import { recordAudit } from "../audit/service";

const requestInput = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("lookup"),
      email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    })
    .strict(),
  z
    .object({
      action: z.literal("erase"),
      id: z.cuid(),
      confirmed: z.literal("true"),
    })
    .strict(),
]);

export async function handleAlertRequest(actorId: string, input: unknown) {
  const request = requestInput.parse(input);
  return database().$transaction(async (tx) => {
    const actor = await tx.administrativeUser.findUnique({
      where: { id: actorId },
      select: { active: true, role: true },
    });
    if (!actor?.active || actor.role !== "ADMIN")
      throw new AppError(
        403,
        "Somente administradores podem atender pedidos de exclusão.",
      );

    if (request.action === "lookup") {
      const alert = await tx.alert.findUnique({
        where: { normalizedEmail: request.email },
        select: { id: true },
      });
      return alert
        ? {
            id: alert.id,
            message: "Alerta localizado. Confira o endereço antes de excluir.",
          }
        : { message: "Nenhum alerta cadastrado para esse endereço." };
    }

    // Bind confirmation to this subscription even if the address registers again.
    const removed = await tx.alert.deleteMany({ where: { id: request.id } });
    if (!removed.count)
      return { message: "Este alerta já foi removido do banco ativo." };
    await recordAudit(tx, {
      actorUserId: actorId,
      action: "ALERT_ERASED",
      entityType: "Alert",
      entityId: request.id,
    });
    return { message: "Alerta excluído do banco ativo." };
  });
}
