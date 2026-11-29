import { verify, hash } from "@node-rs/argon2";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError, digest, token, rateLimit } from "../../lib/security";
export const sessionCookie = "cp_session";
export const cookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure:
    process.env.APP_ENV === "production" || process.env.APP_ENV === "staging",
  path: "/",
  maxAge: 8 * 3600,
};
const credentials = z
  .object({
    email: z
      .email()
      .max(254)
      .transform((v) => v.toLowerCase()),
    password: z.string().min(1).max(128),
  })
  .strict();
let dummy: Promise<string> | undefined;
export async function authenticate(input: unknown, oldToken?: string) {
  const values = credentials.parse(input);
  await rateLimit("login-account", values.email, 8);
  const db = database(),
    user = await db.administrativeUser.findUnique({
      where: { email: values.email },
    });
  const fallback = await (dummy ??= hash(token(), {
    algorithm: 2,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  }));
  let valid = false;
  try {
    valid = await verify(user?.passwordHash || fallback, values.password);
  } catch {
    valid = false;
  }
  if (!valid || !user?.active) {
    await db.auditEvent.create({
      data: { action: "LOGIN_FAILED", entityType: "Session" },
    });
    throw new AppError(401, "E-mail ou senha incorretos.");
  }
  const value = token();
  await db.$transaction(async (tx) => {
    if (oldToken)
      await tx.session.deleteMany({ where: { tokenHash: digest(oldToken) } });
    await tx.session.create({
      data: {
        tokenHash: digest(value),
        userId: user.id,
        expiresAt: new Date(Date.now() + 8 * 3600000),
      },
    });
    await tx.administrativeUser.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await tx.auditEvent.create({
      data: { actorUserId: user.id, action: "LOGIN", entityType: "Session" },
    });
  });
  return value;
}
export async function session(value: string | undefined) {
  if (!value || !/^([a-f0-9]{64})$/.test(value)) return null;
  const found = await database().session.findUnique({
    where: { tokenHash: digest(value) },
    include: { user: true },
  });
  if (!found || found.expiresAt <= new Date() || !found.user.active)
    return null;
  return {
    id: found.user.id,
    name: found.user.name,
    role: found.user.role,
    sessionId: found.id,
  };
}
export async function logout(value: string) {
  const found = await session(value);
  await database().$transaction(async (tx) => {
    await tx.session.deleteMany({ where: { tokenHash: digest(value) } });
    if (found)
      await tx.auditEvent.create({
        data: {
          actorUserId: found.id,
          action: "LOGOUT",
          entityType: "Session",
        },
      });
  });
}
