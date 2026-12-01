import { verify } from "@node-rs/argon2";
import { Prisma } from "@prisma/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError, digest, token } from "../../lib/security";
import { lockAccountSession } from "./account-session";
import { accountMailMode, sendAccountMail } from "./mail";
import { publicAuthMethods } from "./methods";
import { providerProof, requireFreshProviderSignIn } from "./provider-proof";
import { verifiedContact } from "./supabase";

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const phone = z.string().trim().regex(/^\+[1-9][0-9]{7,14}$/);
const startSchema = z.discriminatedUnion("channel", [
  z.object({ channel: z.literal("email"), destination: email, password: z.string().min(1).max(128).optional() }).strict(),
  z.object({ channel: z.literal("phone"), destination: phone }).strict(),
]);
const confirmSchema = z.object({
  code: z.string().trim().regex(/^([0-9]{6,10}|[a-f0-9]{64})$/).optional(),
}).strict();
export class ContactFieldError extends AppError {
  constructor(status: number, message: string, public field: "code" | "destination" | "password") {
    super(status, message);
  }
}

const invalid = () => new ContactFieldError(400, "Confirmação inválida ou expirada.", "code");
const collision = () => new ContactFieldError(409, "Este contato está indisponível.", "destination");
type ClientFactory = () => Promise<SupabaseClient>;

type Verification = "email-code" | "provider-email" | "sms";
export type PendingContactChange = {
  channel: "email" | "phone";
  destination: string;
  expiresAt: string;
  verification: Verification;
};

function verificationFor(channel: "email" | "phone", local: boolean): Verification {
  if (local) return "email-code";
  return channel === "email" ? "provider-email" : "sms";
}

export async function pendingContactChange(accountId: string, value: string): Promise<PendingContactChange | null> {
  return database().$transaction(async (tx) => {
    const current = await lockAccountSession(tx, accountId, value);
    const pending = await tx.publicAccountContactChange.findUnique({ where: { sessionId: current.id } });
    if (!pending || pending.accountId !== accountId || pending.expiresAt <= new Date()) return null;
    const channel = pending.channel === "EMAIL" ? "email" : "phone";
    return {
      channel, destination: pending.destination, expiresAt: pending.expiresAt.toISOString(),
      verification: verificationFor(channel, Boolean(pending.challengeHash)),
    };
  });
}

async function ensureAvailable(tx: Prisma.TransactionClient, channel: "email" | "phone", destination: string, accountId: string) {
  const owner = await tx.publicAccount.findUnique({
    where: channel === "email" ? { email: destination } : { phone: destination },
    select: { id: true },
  });
  if (owner && owner.id !== accountId) throw collision();
}

export async function startContactChange(accountId: string, value: string, input: unknown, createClient: ClientFactory) {
  const data = startSchema.parse(input);
  const db = database();
  const account = await db.publicAccount.findUniqueOrThrow({ where: { id: accountId } });
  const code = token();
  const emailMode = account.supabaseUserId ? null : accountMailMode();
  let provider: { client: SupabaseClient; sessionHash: string } | undefined;
  if (account.supabaseUserId) {
    if (!(await publicAuthMethods())[data.channel])
      throw new AppError(503, "Verificação temporariamente indisponível para este canal.");
    const client = await createClient();
    const proof = await providerProof(client);
    requireFreshProviderSignIn(proof.signInAt);
    if (proof.user.id !== account.supabaseUserId) throw new AppError(401, "Entre novamente na conta vinculada.");
    provider = { client, sessionHash: proof.sessionHash };
  } else {
    if (data.channel !== "email")
      throw new AppError(422, "A troca por telefone está disponível para contas vinculadas ao Supabase.");
    if (!emailMode) throw new AppError(503, "Envio de e-mail indisponível.");
    if (emailMode === "local" && !data.destination.endsWith("@example.test"))
      throw new ContactFieldError(422, "Use um endereço de teste terminado em @example.test.", "destination");
    if (!account.passwordHash || !data.password || !(await verify(account.passwordHash, data.password).catch(() => false)))
      throw new ContactFieldError(401, "Senha atual incorreta.", "password");
  }

  const pending = await db.$transaction(async (tx) => {
    const current = await lockAccountSession(tx, accountId, value);
    const owner = await tx.publicAccount.findUniqueOrThrow({ where: { id: accountId } });
    if (owner.supabaseUserId !== account.supabaseUserId || owner.passwordHash !== account.passwordHash ||
        (provider && current.providerGrantHash !== provider.sessionHash))
      throw new AppError(401, "Entre novamente para alterar seu contato.");
    if (owner[data.channel] === data.destination)
      throw new ContactFieldError(422, "Informe um novo contato.", "destination");
    await ensureAvailable(tx, data.channel, data.destination, accountId);
    const active = await tx.publicAccountContactChange.findUnique({ where: { accountId } });
    if (active && active.expiresAt > new Date())
      throw new AppError(409, "Já há uma troca pendente. Confirme o pedido ou encerre a sessão para iniciar outro.");
    await tx.publicAccountContactChange.deleteMany({ where: { accountId } });
    return tx.publicAccountContactChange.create({ data: {
      accountId, sessionId: current.id, channel: data.channel === "email" ? "EMAIL" : "PHONE",
      destination: data.destination, challengeHash: provider ? null : digest(code),
      expiresAt: new Date(Date.now() + 30 * 60_000),
    } });
  });

  try {
    if (provider) {
      const attributes = data.channel === "email" ? { email: data.destination } : { phone: data.destination };
      const options = data.channel === "email" ? {
        emailRedirectTo: new URL("/auth/callback?flow=contact", process.env.APP_BASE_URL || "http://localhost:3000").href,
      } : undefined;
      const { error } = await provider.client.auth.updateUser(attributes, options);
      if (error) throw new AppError(error.status === 429 ? 429 : 503, "Não foi possível iniciar a verificação do novo contato.");
    } else {
      await sendAccountMail({
        to: data.destination, subject: "Confirme seu novo e-mail no Curso Público",
        text: "Para confirmar o novo e-mail na mesma sessão em até 30 minutos, informe este código: " + code,
      });
    }
  } catch (error) {
    await db.publicAccountContactChange.deleteMany({ where: { accountId, sessionId: pending.sessionId, expiresAt: pending.expiresAt } });
    if (error instanceof AppError) throw error;
    throw new AppError(503, "Não foi possível enviar a confirmação do novo contato.");
  }
  return { channel: data.channel, expiresAt: pending.expiresAt, verification: verificationFor(data.channel, !provider) };
}

export async function confirmContactChange(accountId: string, value: string, input: unknown, createClient: ClientFactory) {
  const { code } = confirmSchema.parse(input);
  const db = database();
  const pending = await db.$transaction(async (tx) => {
    const current = await lockAccountSession(tx, accountId, value);
    const change = await tx.publicAccountContactChange.findUnique({ where: { accountId } });
    if (!change || change.sessionId !== current.id || change.expiresAt <= new Date()) throw invalid();
    return change;
  });
  const channel = pending.channel === "EMAIL" ? "email" : "phone";
  let providerId: string | null = null;
  if (pending.challengeHash) {
    if (!code || digest(code) !== pending.challengeHash) throw invalid();
  } else {
    const client = await createClient();
    const original = await providerProof(client);
    const owner = await db.publicAccount.findUnique({ where: { id: accountId }, select: { supabaseUserId: true } });
    if (owner?.supabaseUserId !== original.user.id) throw invalid();
    if (code) {
      if (!/^\d{6,10}$/.test(code)) throw invalid();
      const { error } = await client.auth.verifyOtp(channel === "email"
        ? { email: pending.destination, token: code, type: "email_change" }
        : { phone: pending.destination, token: code, type: "phone_change" });
      if (error) throw invalid();
    }
    const { user } = await providerProof(client);
    if (user.id !== original.user.id) throw invalid();
    const verified = verifiedContact(user, channel);
    if (verified.value !== pending.destination) throw invalid();
    providerId = user.id;
  }

  try {
    await db.$transaction(async (tx) => {
      const current = await lockAccountSession(tx, accountId, value);
      const removed = await tx.publicAccountContactChange.deleteMany({ where: {
        accountId, sessionId: current.id, destination: pending.destination, channel: pending.channel,
        challengeHash: pending.challengeHash, AND: [{ expiresAt: pending.expiresAt }, { expiresAt: { gt: new Date() } }],
      } });
      if (!removed.count) throw invalid();
      await ensureAvailable(tx, channel, pending.destination, accountId);
      const confirmedAt = new Date();
      const changed = await tx.publicAccount.updateMany({
        where: { id: accountId, supabaseUserId: providerId },
        data: channel === "email" ? { email: pending.destination, emailVerifiedAt: confirmedAt }
          : { phone: pending.destination, phoneVerifiedAt: confirmedAt },
      });
      if (!changed.count) throw invalid();
      await tx.publicAccountToken.deleteMany({ where: { accountId } });
      await tx.publicAccountSession.deleteMany({ where: { accountId } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw collision();
    throw error;
  }
  return { message: "Contato atualizado. Entre novamente para continuar." };
}
