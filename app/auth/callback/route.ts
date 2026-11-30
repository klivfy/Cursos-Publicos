import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "../../../src/lib/supabase/server";
import {
  publicCookie,
  publicCookieOptions,
} from "../../../src/modules/public-account/service";
import { createSupabaseAccountSession } from "../../../src/modules/public-account/supabase";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const loginUrl = new URL("/conta/login/?erro=confirmacao", url.origin);
  if (!code) return NextResponse.redirect(loginUrl);

  try {
    const client = await createClient();
    const { error: exchangeError } = await client.auth.exchangeCodeForSession(code);
    if (exchangeError) return NextResponse.redirect(loginUrl);
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return NextResponse.redirect(loginUrl);

    const previous = (await cookies()).get(publicCookie)?.value;
    const value = await createSupabaseAccountSession(data.user, previous);
    const response = NextResponse.redirect(new URL("/conta/", url.origin));
    response.cookies.set(publicCookie, value, publicCookieOptions);
    return response;
  } catch {
    return NextResponse.redirect(loginUrl);
  }
}
