import { hash, verify } from "@node-rs/argon2";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError, digest, rateLimit, token } from "../../lib/security";
import { LocalMailbox } from "../alerts/transport";

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
const passwordSchema = z.string().min(14).max(128);
const options = {
  algorithm: 2 as const,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};
export const publicCookie = "cp_public_session";
export const publicCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: ["production", "staging"].includes(process.env.APP_ENV || ""),
  maxAge: 8 * 3600,
};

export async function register(input: unknown) {
  const { email } = z.object({ email: emailSchema }).strict().parse(input);
  if (!["test", "development"].includes(process.env.APP_ENV || ""))
    throw new AppError(503, "Cadastro temporariamente indisponível.");
  if (!email.endsWith("@example.test"))
    throw new AppError(
      422,
      "Use um endereço de teste terminado em @example.test.",
    );
  await rateLimit("public-register", email, 4, 3600);
  const db = database();
  const value = token();
  const account = await db.$transaction(async (tx) => {
    const row = await tx.publicAccount.upsert({
      where: { email },
      create: { email },
      update: {},
    });
    await tx.$queryRaw`SELECT id FROM "PublicAccount" WHERE id = ${row.id} FOR UPDATE`;
    const current = await tx.publicAccount.findUniqueOrThrow({
      where: { id: row.id },
    });
    if (current.emailVerifiedAt || current.disabledAt) return null;
    await tx.publicAccountToken.upsert({
      where: {
        accountId_purpose: { accountId: row.id, purpose: "VERIFY_EMAIL" },
      },
      create: {
        accountId: row.id,
        purpose: "VERIFY_EMAIL",
        tokenHash: digest(value),
        expiresAt: new Date(Date.now() + 86400000),
      },
      update: {
        tokenHash: digest(value),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    return row;
  });
  if (account) {
    const link = new URL(
      "/conta/confirmar/#token=" + value,
      process.env.APP_BASE_URL || "http://localhost:3000",
    );
    try {
      await new LocalMailbox().send({
        to: email,
        subject: "Confirme sua conta no Curso Público",
        text:
          "Para concluir seu cadastro em até 24 horas, acesse: " + link.href,
      });
    } catch {
      await db.publicAccountToken.deleteMany({
        where: { tokenHash: digest(value), purpose: "VERIFY_EMAIL" },
      });
      throw new AppError(
        503,
        "Não foi possível enviar a confirmação. Tente novamente.",
      );
    }
  }
  return {
    message:
      "Se o endereço puder ser cadastrado, enviaremos um link de confirmação.",
  };
}

export async function confirm(input: unknown) {
  const data = z
    .object({
      token: tokenSchema,
      password: passwordSchema,
      name: z.string().trim().max(100),
    })
    .strict()
    .parse(input);
  const passwordHash = await hash(data.password, options);
  return database().$transaction(async (tx) => {
    const challenge = await tx.publicAccountToken.findUnique({
      where: { tokenHash: digest(data.token) },
    });
    if (!challenge) throw new AppError(400, "Link inválido ou expirado.");
    await tx.$queryRaw`SELECT id FROM "PublicAccount" WHERE id = ${challenge.accountId} FOR UPDATE`;
    const removed = await tx.publicAccountToken.deleteMany({
      where: {
        tokenHash: digest(data.token),
        purpose: "VERIFY_EMAIL",
        expiresAt: { gt: new Date() },
      },
    });
    if (!removed.count) throw new AppError(400, "Link inválido ou expirado.");
    const updated = await tx.publicAccount.updateMany({
      where: {
        id: challenge.accountId,
        emailVerifiedAt: null,
        disabledAt: null,
      },
      data: {
        passwordHash,
        emailVerifiedAt: new Date(),
        displayName: data.name || null,
      },
    });
    if (!updated.count) throw new AppError(400, "Link inválido ou expirado.");
    return { message: "Conta confirmada. Você já pode entrar." };
  });
}

let dummy: Promise<string> | undefined;
export async function login(input: unknown, previous?: string) {
  const data = z
    .object({ email: emailSchema, password: z.string().min(1).max(128) })
    .strict()
    .parse(input);
  await rateLimit("public-login", data.email, 8);
  const db = database();
  const account = await db.publicAccount.findUnique({
    where: { email: data.email },
  });
  const fallback = await (dummy ??= hash(token(), options));
  let valid = false;
  try {
    valid = await verify(account?.passwordHash || fallback, data.password);
  } catch {
    valid = false;
  }
  if (!valid || !account?.emailVerifiedAt || account.disabledAt)
    throw new AppError(401, "E-mail ou senha incorretos.");
  const value = token();
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "PublicAccount" WHERE id = ${account.id} FOR UPDATE`;
    const current = await tx.publicAccount.findUnique({
      where: { id: account.id },
    });
    if (
      !current ||
      current.disabledAt ||
      !current.emailVerifiedAt ||
      current.passwordHash !== account.passwordHash
    )
      throw new AppError(401, "E-mail ou senha incorretos.");
    if (previous)
      await tx.publicAccountSession.deleteMany({
        where: { tokenHash: digest(previous) },
      });
    await tx.publicAccountSession.create({
      data: {
        tokenHash: digest(value),
        accountId: current.id,
        expiresAt: new Date(Date.now() + 8 * 3600000),
      },
    });
  });
  return value;
}

export async function session(value?: string) {
  if (!value || !/^[a-f0-9]{64}$/.test(value)) return null;
  const found = await database().publicAccountSession.findUnique({
    where: { tokenHash: digest(value) },
    include: { account: true },
  });
  if (
    !found ||
    found.expiresAt <= new Date() ||
    found.account.disabledAt ||
    !found.account.emailVerifiedAt
  )
    return null;
  return {
    id: found.account.id,
    name: found.account.displayName,
    email: found.account.email,
  };
}
