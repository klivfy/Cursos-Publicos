import type { Prisma } from "@prisma/client";
import { AppError, digest } from "../../lib/security";

export const expiredAccountSession = () => new AppError(401, "Entre novamente para continuar.");

export async function lockAccountSession(tx: Prisma.TransactionClient, accountId: string, value: string) {
  await tx.$queryRaw`SELECT id FROM "PublicAccount" WHERE id = ${accountId} FOR UPDATE`;
  const [session] = await tx.$queryRaw<{ id: string; createdAt: Date; providerGrantHash: string | null }[]>`
    SELECT s.id, s."createdAt", s."providerGrantHash"
    FROM "PublicAccountSession" s JOIN "PublicAccount" a ON a.id = s."accountId"
    WHERE a.id = ${accountId} AND s."tokenHash" = ${digest(value)}
      AND s."expiresAt" > now() AND a."disabledAt" IS NULL
      AND (a."emailVerifiedAt" IS NOT NULL OR a."phoneVerifiedAt" IS NOT NULL)
    FOR UPDATE OF s`;
  if (!session) throw expiredAccountSession();
  return session;
}
