import { z } from "zod";
import { database } from "../../lib/database";
import { AppError } from "../../lib/security";
import { lockAccountSession } from "./account-session";

const request = z.object({ kind: z.enum(["EXPORT", "DELETE"]) }).strict();
const requestFields = { id: true, kind: true, createdAt: true } as const;

export async function privacyRequests(accountId: string, value: string, input?: unknown) {
  const data = input === undefined ? undefined : request.parse(input);
  return database().$transaction(async (tx) => {
    await lockAccountSession(tx, accountId, value);
    if (data) return tx.publicAccountPrivacyRequest.upsert({
      where: { accountId_kind: { accountId, kind: data.kind } },
      create: { accountId, kind: data.kind },
      update: {},
      select: requestFields,
    });
    return tx.publicAccountPrivacyRequest.findMany({
      where: { accountId },
      select: requestFields,
      orderBy: { createdAt: "desc" },
    });
  });
}

export async function exportOwnAccount(accountId: string, value: string) {
  return database().$transaction(async (tx) => {
    await lockAccountSession(tx, accountId, value);
    const account = await tx.publicAccount.findUniqueOrThrow({
      where: { id: accountId },
      select: {
        displayName: true, email: true, emailVerifiedAt: true,
        phone: true, phoneVerifiedAt: true, alertPreferences: true, createdAt: true,
        favorites: {
          select: { createdAt: true, course: { select: { slug: true, title: true } } },
          orderBy: { createdAt: "asc" },
        },
        sessions: {
          where: { expiresAt: { gt: new Date() } },
          select: { createdAt: true, expiresAt: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    await tx.publicAccountPrivacyRequest.upsert({
      where: { accountId_kind: { accountId, kind: "EXPORT" } },
      create: { accountId, kind: "EXPORT" },
      update: {},
    });
    const requests = await tx.publicAccountPrivacyRequest.findMany({
      where: { accountId }, select: requestFields, orderBy: { createdAt: "asc" },
    });
    return { exportedAt: new Date(), account, requests };
  });
}

const pageSchema = z.coerce.number().int().min(1).max(1000);

export async function privacyInbox(actorId: string, inputPage: unknown) {
  const page = pageSchema.parse(inputPage);
  return database().$transaction(async (tx) => {
    const [operator] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "AdministrativeUser" WHERE id = ${actorId} AND active AND role = 'ADMIN' FOR SHARE`;
    if (!operator) throw new AppError(403, "Área restrita à administração.");
    const size = 30;
    const requests = await tx.publicAccountPrivacyRequest.findMany({
      where: { kind: "DELETE" },
      select: { ...requestFields, accountId: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      skip: (page - 1) * size, take: size + 1,
    });
    return { page, hasNext: requests.length > size, requests: requests.slice(0, size) };
  });
}
