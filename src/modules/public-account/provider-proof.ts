import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { AppError, digest } from "../../lib/security";

const claimsSchema = z.object({
  sub: z.string().min(1),
  session_id: z.uuid(),
  amr: z.array(z.object({ method: z.string(), timestamp: z.number().int() })).optional(),
});
const signInMethods = new Set(["otp", "magiclink", "password", "email/signup"]);
const signInWindow = 10 * 60_000;

export async function providerProof(client: SupabaseClient) {
  const { data } = await client.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new AppError(401, "Entre novamente pelo Supabase para continuar.");
  const observedAt = Date.now();
  const [verified, signed] = await Promise.all([
    client.auth.getUser(accessToken),
    client.auth.getClaims(accessToken),
  ]);
  const claims = claimsSchema.safeParse(signed.data?.claims);
  const user = verified.data.user;
  if (verified.error || signed.error || !user || !claims.success || claims.data.sub !== user.id)
    throw new AppError(401, "Entre novamente pelo Supabase para continuar.");

  const signInAt = Math.min(...(claims.data.amr ?? [])
    .filter(({ method }) => signInMethods.has(method))
    .map(({ timestamp }) => timestamp * 1000));
  return { user, sessionHash: digest(claims.data.session_id), signInAt, observedAt };
}

export function requireFreshProviderSignIn(signInAt: number, now = Date.now()) {
  if (!Number.isFinite(signInAt) || signInAt > now + 30_000 || now >= signInAt + signInWindow)
    throw new AppError(401, "Solicite um novo link ou código para entrar.");
  return new Date(signInAt + signInWindow + 60_000);
}
