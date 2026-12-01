import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "../../../../src/lib/supabase/server";
import { failure } from "../../../../src/lib/http";
import {
  rateLimit,
  requestIdentity,
  requireOrigin,
} from "../../../../src/lib/security";
import {
  publicCookie,
  publicCookieOptions,
} from "../../../../src/modules/public-account/service";
import { createSupabaseAccountSession } from "../../../../src/modules/public-account/supabase";
import { providerProof } from "../../../../src/modules/public-account/provider-proof";
import { publicAuthMethods } from "../../../../src/modules/public-account/methods";
import { AppError } from "../../../../src/lib/security";

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    await rateLimit("supabase-account-session", requestIdentity(request), 20);
    if (!(await publicAuthMethods()).phone)
      throw new AppError(503, "O acesso por SMS está temporariamente indisponível.");
    const proof = await providerProof(await createClient());

    const previous = (await cookies()).get(publicCookie)?.value;
    const value = await createSupabaseAccountSession(proof, previous, "phone");
    const response = NextResponse.json({ message: "Entrada realizada." });
    response.cookies.set(publicCookie, value, publicCookieOptions);
    return response;
  } catch (error) {
    return failure(error);
  }
}
