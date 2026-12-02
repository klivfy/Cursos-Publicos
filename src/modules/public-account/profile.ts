import { z } from "zod";
import { database } from "../../lib/database";
import { AppError } from "../../lib/security";
import { lockAccountSession } from "./account-session";

const preferences = z.object({
  areas: z.array(z.string().trim().min(1).max(100)).max(12),
  modalities: z.array(z.enum(["ONLINE", "IN_PERSON", "HYBRID"])).max(3),
}).strict();
const defaults = { areas: [], modalities: [] };
const patch = z.object({
  name: z.string().trim().max(100).nullable().optional(),
  alertPreferences: preferences.optional(),
}).strict().refine(({ name, alertPreferences }) => name !== undefined || alertPreferences !== undefined);

export async function readProfile(accountId: string, value: string, input?: unknown) {
  const data = input === undefined ? undefined : patch.parse(input);
  return database().$transaction(async (tx) => {
    await lockAccountSession(tx, accountId, value);
    const select = {
      displayName: true, email: true, phone: true, emailVerifiedAt: true, phoneVerifiedAt: true,
      supabaseUserId: true, passwordHash: true, alertPreferences: true, createdAt: true,
    } as const;
    const where = { id: accountId };
    const profile = data ? await tx.publicAccount.update({
      where,
      data: {
        ...(data.name !== undefined && { displayName: data.name || null }),
        ...(data.alertPreferences && { alertPreferences: {
          areas: [...new Set(data.alertPreferences.areas)],
          modalities: [...new Set(data.alertPreferences.modalities)],
        } }),
      },
      select,
    }) : await tx.publicAccount.findUniqueOrThrow({ where, select });
    return {
      name: profile.displayName,
      email: profile.emailVerifiedAt ? profile.email : null,
      emailVerifiedAt: profile.emailVerifiedAt,
      phone: profile.phoneVerifiedAt ? profile.phone : null,
      phoneVerifiedAt: profile.phoneVerifiedAt,
      authProvider: profile.supabaseUserId ? "supabase" : "local",
      canChangeLocalEmail: Boolean(profile.passwordHash),
      alertPreferences: preferences.safeParse(profile.alertPreferences).data ?? defaults,
      createdAt: profile.createdAt,
    };
  });
}

const revoke = z.union([
  z.object({ sessionId: z.uuid() }).strict(),
  z.object({ scope: z.enum(["others", "all"]) }).strict(),
]);

export async function listSessions(accountId: string, value: string) {
  return database().$transaction(async (tx) => {
    const current = await lockAccountSession(tx, accountId, value);
    const sessions = await tx.publicAccountSession.findMany({
      where: { accountId, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, expiresAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
    return sessions.map((row) => ({ ...row, current: row.id === current.id }));
  });
}

export async function revokeSessions(accountId: string, value: string, input: unknown) {
  const command = revoke.parse(input);
  return database().$transaction(async (tx) => {
    const current = await lockAccountSession(tx, accountId, value);
    const removed = await tx.publicAccountSession.deleteMany({ where: {
      accountId,
      ...("sessionId" in command
        ? { id: command.sessionId, expiresAt: { gt: new Date() } }
        : command.scope === "others" ? { id: { not: current.id } } : {}),
    } });
    if ("sessionId" in command && !removed.count)
      throw new AppError(404, "Sessão não encontrada.");
    return {
      revoked: removed.count,
      currentRevoked: "sessionId" in command ? command.sessionId === current.id : command.scope === "all",
    };
  });
}
