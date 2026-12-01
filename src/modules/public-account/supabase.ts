import { Prisma } from "@prisma/client";
import type { User } from "@supabase/supabase-js";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError, digest, token } from "../../lib/security";
import { requireFreshProviderSignIn, type providerProof } from "./provider-proof";
import type { PublicAuthChannel } from "./methods";

const email = z.email().max(254);
const phone = z.string().regex(/^\+[1-9][0-9]{7,14}$/);
const conflict = () => new AppError(
  409,
  "Já existe uma conta para este contato. Entre com o método anterior ou fale com a equipe do portal.",
);

export function verifiedContact(user: User, channel: PublicAuthChannel) {
  const confirmedAt = channel === "email" ? user.email_confirmed_at : user.phone_confirmed_at;
  const value = channel === "email"
    ? email.safeParse(user.email?.trim().toLowerCase())
    : phone.safeParse(user.phone?.trim().replace(/^\+?/, "+"));
  const at = confirmedAt ? new Date(confirmedAt) : null;
  if (!value.success || !at || !Number.isFinite(at.getTime()))
    throw new AppError(401, "Confirme seu contato para continuar.");
  return { value: value.data, at };
}

export async function createSupabaseAccountSession(
  proof: Awaited<ReturnType<typeof providerProof>>,
  previous: string | undefined,
  channel: PublicAuthChannel,
) {
  const { user, sessionHash, signInAt, observedAt } = proof;
  const expiresAt = requireFreshProviderSignIn(signInAt);
  const contact = verifiedContact(user, channel);
  const db = database();
  const value = token();

  try {
    await db.$transaction(async (tx) => {
      const [owner] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "PublicAccount" WHERE "supabaseUserId" = ${user.id} FOR UPDATE`;
      const existing = owner && await tx.publicAccount.findUniqueOrThrow({ where: { id: owner.id } });
      if (existing?.disabledAt) throw new AppError(403, "Esta conta está desativada.");
      if (existing && await tx.publicAccountProviderGrant.findUnique({ where: { sessionHash } }))
        throw new AppError(401, "Solicite um novo link ou código para entrar.");
      const changedChannel = Boolean(existing?.[channel] && existing[channel] !== contact.value);
      const lastVerification = channel === "email" ? existing?.emailVerifiedAt : existing?.phoneVerifiedAt;
      if (changedChannel && lastVerification && lastVerification.getTime() >= observedAt)
        throw new AppError(401, "Solicite um novo link ou código para entrar.");
      const verifiedAt = changedChannel ? new Date() : contact.at;
      const identity = channel === "email"
        ? { email: contact.value, emailVerifiedAt: verifiedAt }
        : { phone: contact.value, phoneVerifiedAt: verifiedAt };
      if (existing && changedChannel) {
        await tx.publicAccountToken.deleteMany({ where: { accountId: existing.id } });
        await tx.publicAccountSession.deleteMany({ where: { accountId: existing.id } });
      }
      const account = existing
        ? existing[channel] === contact.value
          ? existing
          : await tx.publicAccount.update({ where: { id: existing.id }, data: identity })
        : await tx.publicAccount.create({
            data: {
              supabaseUserId: user.id,
              ...identity,
              displayName: typeof user.user_metadata?.full_name === "string"
                ? user.user_metadata.full_name.trim().slice(0, 100)
                : null,
            },
          });

      await tx.publicAccountProviderGrant.create({ data: { sessionHash, accountId: account.id, expiresAt } });

      if (previous)
        await tx.publicAccountSession.deleteMany({ where: { tokenHash: digest(previous) } });
      await tx.publicAccountSession.create({
        data: {
          tokenHash: digest(value),
          accountId: account.id,
          providerGrantHash: sessionHash,
          expiresAt: new Date(Date.now() + 8 * 3600000),
        },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      throw conflict();
    throw error;
  }
  return value;
}
