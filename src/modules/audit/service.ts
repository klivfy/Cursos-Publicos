import type { Prisma } from "@prisma/client";
/** Use the same transaction as the business mutation. Never include credentials. */
export async function recordAudit(
  tx: Prisma.TransactionClient,
  event: {
    actorUserId?: string;
    action: string;
    entityType: string;
    entityId?: string;
    metadata?: Prisma.InputJsonValue;
  },
) {
  return tx.auditEvent.create({ data: event });
}
