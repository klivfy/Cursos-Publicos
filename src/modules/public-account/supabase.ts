import type { User } from "@supabase/supabase-js";
import { database } from "../../lib/database";
import { AppError, digest, token } from "../../lib/security";

function verifiedIdentity(user: User) {
  const email = user.email_confirmed_at ? user.email?.trim().toLowerCase() : null;
  const phone = user.phone_confirmed_at ? user.phone : null;
  if (!email && !phone)
    throw new AppError(401, "Confirme seu e-mail ou telefone para continuar.");
  return {
    email: email || null,
    phone: phone || null,
    emailVerifiedAt: email ? new Date(user.email_confirmed_at!) : null,
    phoneVerifiedAt: phone ? new Date(user.phone_confirmed_at!) : null,
  };
}

export async function createSupabaseAccountSession(
  user: User,
  previous?: string,
) {
  const identity = verifiedIdentity(user);
  const db = database();
  const byId = await db.publicAccount.findUnique({
    where: { supabaseUserId: user.id },
  });
  const byEmail = identity.email
    ? await db.publicAccount.findUnique({ where: { email: identity.email } })
    : null;
  const byPhone = identity.phone
    ? await db.publicAccount.findUnique({ where: { phone: identity.phone } })
    : null;

  if (
    (byEmail && byPhone && byEmail.id !== byPhone.id) ||
    (byId && ((byEmail && byEmail.id !== byId.id) || (byPhone && byPhone.id !== byId.id)))
  )
    throw new AppError(
      409,
      "Essas credenciais estão associadas a contas diferentes. Fale com o suporte.",
    );

  const account = byId || byEmail || byPhone;
  if (account?.disabledAt)
    throw new AppError(403, "Esta conta está desativada.");
  if (account?.supabaseUserId && account.supabaseUserId !== user.id)
    throw new AppError(
      409,
      "Esta credencial já está vinculada a outra conta.",
    );

  const displayName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim().slice(0, 100)
      : null;
  const current = account
    ? await db.publicAccount.update({
        where: { id: account.id },
        data: {
          supabaseUserId: user.id,
          email: account.email || identity.email,
          phone: account.phone || identity.phone,
          emailVerifiedAt: account.emailVerifiedAt || identity.emailVerifiedAt,
          phoneVerifiedAt: account.phoneVerifiedAt || identity.phoneVerifiedAt,
          displayName: account.displayName || displayName,
        },
      })
    : await db.publicAccount.create({
        data: {
          supabaseUserId: user.id,
          ...identity,
          displayName,
        },
      });

  const value = token();
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "PublicAccount" WHERE id = ${current.id} FOR UPDATE`;
    const active = await tx.publicAccount.findUnique({
      where: { id: current.id },
    });
    if (
      !active ||
      active.disabledAt ||
      active.supabaseUserId !== user.id ||
      (!active.emailVerifiedAt && !active.phoneVerifiedAt)
    )
      throw new AppError(401, "Não foi possível validar sua sessão.");
    if (previous)
      await tx.publicAccountSession.deleteMany({
        where: { tokenHash: digest(previous) },
      });
    await tx.publicAccountSession.create({
      data: {
        tokenHash: digest(value),
        accountId: active.id,
        expiresAt: new Date(Date.now() + 8 * 3600000),
      },
    });
  });
  return value;
}
