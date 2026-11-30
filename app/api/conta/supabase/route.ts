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

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    await rateLimit("supabase-account-session", requestIdentity(request), 20);
    const client = await createClient();
    const { data, error } = await client.auth.getUser();
    if (error || !data.user)
      return NextResponse.json(
        { error: "Confirme seu e-mail ou telefone para entrar." },
        { status: 401 },
      );

    const previous = (await cookies()).get(publicCookie)?.value;
    const value = await createSupabaseAccountSession(data.user, previous);
    const response = NextResponse.json({ message: "Entrada realizada." });
    response.cookies.set(publicCookie, value, publicCookieOptions);
    return response;
  } catch (error) {
    return failure(error);
  }
}
