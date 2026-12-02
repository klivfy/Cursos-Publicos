import { hash, verify } from "@node-rs/argon2";
import { z } from "zod";
import type { AccountTokenPurpose, Prisma } from "@prisma/client";
import { database } from "../../lib/database";
import { AppError, digest, rateLimit, token } from "../../lib/security";
import { accountMailMode, sendAccountMail } from "./mail";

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
  const mode = accountMailMode();
  if (!mode)
    throw new AppError(503, "Cadastro temporariamente indisponível.");
  if (mode === "local" && !email.endsWith("@example.test"))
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
      await sendAccountMail({
        to: email,
        subject: "Confirme sua conta no Curso Público",
        text:
          "Para concluir seu cadastro em até 24 horas, acesse: " + link.href,
      });
    } catch {
      await db.publicAccountToken.deleteMany({
        where: { tokenHash: digest(value), purpose: "VERIFY_EMAIL" },
      });
      console.error("Falha na entrega da confirmação de conta pública.");
    }
  }
  return {
    message:
      "Se o endereço puder ser cadastrado, enviaremos um link de confirmação.",
  };
}

async function consumeChallenge(
  tx: Prisma.TransactionClient,
  tokenHash: string,
  purpose: AccountTokenPurpose,
) {
  const challenge = await tx.publicAccountToken.findUnique({
    where: { tokenHash: tokenHash },
  });
  if (!challenge || challenge.purpose !== purpose)
    throw new AppError(400, "Link inválido ou expirado.");
  await tx.$queryRaw`SELECT id FROM "PublicAccount" WHERE id = ${challenge.accountId} FOR UPDATE`;
  const removed = await tx.publicAccountToken.deleteMany({
    where: {
      tokenHash: tokenHash,
      purpose,
      expiresAt: { gt: new Date() },
    },
  });
  if (!removed.count) throw new AppError(400, "Link inválido ou expirado.");
  return challenge.accountId;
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
    const accountId = await consumeChallenge(
      tx,
      digest(data.token),
      "VERIFY_EMAIL",
    );
    const updated = await tx.publicAccount.updateMany({
      where: {
        id: accountId,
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

export async function requestReset(input: unknown) {
  const { email } = z.object({ email: emailSchema }).strict().parse(input);
  const mode = accountMailMode();
  if (!mode)
    throw new AppError(503, "Recuperação temporariamente indisponível.");

  await rateLimit("public-reset-email", email, 4, 3600);
  const message =
    "Se houver uma conta confirmada para esse endereço, enviaremos as instruções.";
  if (mode === "local" && !email.endsWith("@example.test")) return { message };
  const db = database();
  const value = token();
  const tokenHash = digest(value);
  const issued = await db.$transaction(async (tx) => {
    const [account] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "PublicAccount" WHERE email = ${email}
      AND "emailVerifiedAt" IS NOT NULL AND "passwordHash" IS NOT NULL
      AND "disabledAt" IS NULL FOR UPDATE`;
    if (!account) return false;
    const purpose = "RESET_PASSWORD" as const;
    const dates = {
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 60_000),
    };
    await tx.publicAccountToken.upsert({
      where: { accountId_purpose: { accountId: account.id, purpose } },
      create: { accountId: account.id, purpose, tokenHash, ...dates },
      update: { tokenHash, ...dates },
    });
    return true;
  });
  if (issued) {
    try {
      const link = new URL(
        "/conta/redefinir/#token=" + value,
        process.env.APP_BASE_URL || "http://localhost:3000",
      );
      await sendAccountMail({
        to: email,
        subject: "Redefinir sua senha no Curso Público",
        text:
          "Para escolher uma nova senha em até 30 minutos, acesse " + link.href,
      });
    } catch {
      await db.publicAccountToken.deleteMany({ where: { tokenHash } });
      console.error(
        "Falha na entrega da mensagem de recuperação de conta pública.",
      );
    }
  }
  return { message };
}

export async function resetPassword(input: unknown) {
  const data = z
    .object({ token: tokenSchema, password: passwordSchema })
    .strict()
    .parse(input);
  const tokenHash = digest(data.token);
  const db = database();
  const valid = await db.publicAccountToken.findFirst({
    where: {
      tokenHash,
      purpose: "RESET_PASSWORD",
      expiresAt: { gt: new Date() },
    },
    select: { accountId: true },
  });
  if (!valid) throw new AppError(400, "Link inválido ou expirado.");
  const passwordHash = await hash(data.password, options);
  await db.$transaction(async (tx) => {
    const accountId = await consumeChallenge(tx, tokenHash, "RESET_PASSWORD");
    const changed = await tx.publicAccount.updateMany({
      where: {
        id: accountId,
        emailVerifiedAt: { not: null },
        passwordHash: { not: null },
        disabledAt: null,
      },
      data: { passwordHash },
    });
    if (!changed.count) throw new AppError(400, "Link inválido ou expirado.");
    await tx.publicAccountSession.deleteMany({ where: { accountId } });
  });
  return { message: "Senha atualizada. Entre novamente com a nova senha." };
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
      current.email !== data.email ||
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
    (!found.account.emailVerifiedAt && !found.account.phoneVerifiedAt)
  )
    return null;
  return {
    id: found.account.id,
    name: found.account.displayName,
    email: found.account.email,
    phone: found.account.phone,
  };
}
