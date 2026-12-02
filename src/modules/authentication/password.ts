import { hash } from "@node-rs/argon2";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError, digest, logEvent, rateLimit, token } from "../../lib/security";
import { accountMailMode, sendAccountMail } from "../public-account/mail";
import {
  adminHashOptions,
  adminPassword,
  lockAdminCredentials,
  verifyAdminPassword,
} from "./service";

const linkToken = z.string().regex(/^[a-f0-9]{64}$/, "Link inválido ou expirado.");
const recoveryResponse = {
  message: "Se houver uma conta administrativa ativa para esse e-mail, enviaremos as instruções.",
};
const invalidLink = () => new AppError(400, "Link inválido ou expirado. Solicite outro link.");

export async function requestAdminPasswordReset(
  input: unknown,
  deferDelivery?: (send: () => Promise<void>) => void,
) {
  const { email } = z.object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  }).strict().parse(input);
  const mode = accountMailMode("admin");
  if (!mode)
    throw new AppError(503, "A recuperação por e-mail está temporariamente indisponível.");
  await rateLimit("admin-reset-email", email, 4, 3600);
  if (mode === "local" && !email.endsWith("@example.test")) return recoveryResponse;

  const db = database();
  const value = token();
  const tokenHash = digest(value);
  const issued = await db.$transaction(async (tx) => {
    const [user] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "AdministrativeUser" WHERE email = ${email} AND active FOR UPDATE`;
    if (!user) return false;
    const createdAt = new Date();
    const dates = { createdAt, expiresAt: new Date(createdAt.getTime() + 30 * 60_000) };
    await tx.administrativePasswordReset.upsert({
      where: { userId: user.id },
      create: { userId: user.id, tokenHash, ...dates },
      update: { tokenHash, ...dates },
    });
    return true;
  });
  if (!issued) return recoveryResponse;

  const send = async () => {
    try {
      const url = new URL("/admin/redefinir-senha/#token=" + value, process.env.APP_BASE_URL || "http://localhost:3000");
      await sendAccountMail({
        to: email,
        subject: "Redefina sua senha administrativa no Curso Público",
        text: "Use este link em até 30 minutos para redefinir sua senha administrativa: " + url.href,
      }, "admin");
    } catch {
      logEvent("admin_password_reset_delivery_failed");
      try {
        await db.administrativePasswordReset.deleteMany({ where: { tokenHash } });
      } catch {
        logEvent("admin_password_reset_cleanup_failed");
      }
    }
  };
  if (mode === "smtp" && deferDelivery) deferDelivery(send);
  else await send();
  return recoveryResponse;
}

async function savePassword(
  tx: Prisma.TransactionClient,
  userId: string,
  passwordHash: string,
  action: "ADMIN_PASSWORD_RESET" | "ADMIN_PASSWORD_CHANGED",
) {
  await tx.administrativeUser.update({ where: { id: userId }, data: { passwordHash } });
  await tx.administrativePasswordReset.deleteMany({ where: { userId } });
  await tx.session.deleteMany({ where: { userId } });
  await tx.auditEvent.create({
    data: { actorUserId: userId, entityId: userId, entityType: "AdministrativeUser", action },
  });
}

export async function resetAdminPassword(input: unknown) {
  const data = z.object({ token: z.string(), password: adminPassword }).strict().parse(input);
  if (!linkToken.safeParse(data.token).success) throw invalidLink();
  const db = database();
  const tokenHash = digest(data.token);
  const challenge = await db.administrativePasswordReset.findUnique({ where: { tokenHash } });
  if (!challenge || challenge.expiresAt <= new Date()) throw invalidLink();
  const passwordHash = await hash(data.password, adminHashOptions);
  await db.$transaction(async (tx) => {
    const user = await lockAdminCredentials(tx, challenge.userId);
    if (!user?.active) throw invalidLink();
    const consumed = await tx.administrativePasswordReset.deleteMany({
      where: { userId: challenge.userId, tokenHash, expiresAt: { gt: new Date() } },
    });
    if (!consumed.count) throw invalidLink();
    await savePassword(tx, challenge.userId, passwordHash, "ADMIN_PASSWORD_RESET");
  });
}

export async function changeAdminPassword(userId: string, sessionToken: string, input: unknown) {
  const data = z.object({
    currentPassword: z.string().min(1).max(128),
    password: adminPassword,
  }).strict().parse(input);
  await rateLimit("admin-password-change", userId, 8);
  const db = database();
  const before = await db.administrativeUser.findUnique({ where: { id: userId } });
  if (!before?.active || !await verifyAdminPassword(before.passwordHash, data.currentPassword))
    throw new AppError(401, "A senha atual está incorreta.");
  if (data.password === data.currentPassword)
    throw new AppError(422, "Escolha uma senha diferente da atual.");

  const passwordHash = await hash(data.password, adminHashOptions);
  await db.$transaction(async (tx) => {
    const user = await lockAdminCredentials(tx, userId);
    const session = await tx.session.findUnique({ where: { tokenHash: digest(sessionToken) } });
    if (!user?.active || user.passwordHash !== before.passwordHash ||
        session?.userId !== userId || session.expiresAt <= new Date())
      throw new AppError(401, "Entre novamente para continuar.");
    await savePassword(tx, userId, passwordHash, "ADMIN_PASSWORD_CHANGED");
  });
}
