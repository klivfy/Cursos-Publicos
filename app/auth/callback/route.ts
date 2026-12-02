import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "../../../src/lib/supabase/server";
import {
  publicCookie,
  publicCookieOptions,
} from "../../../src/modules/public-account/service";
import { createSupabaseAccountSession } from "../../../src/modules/public-account/supabase";
import { providerProof } from "../../../src/modules/public-account/provider-proof";
import { confirmContactChange } from "../../../src/modules/public-account/contact";
import { clearAccountCookie, publicAccountContext } from "../../../src/modules/public-account/http";
import { publicAuthMethods } from "../../../src/modules/public-account/methods";
import { AppError } from "../../../src/lib/security";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  if (params.get("flow") === "contact") {
    const redirect = (location: string) => new NextResponse(null, {
      status: 303, headers: { Location: location, "Cache-Control": "no-store" },
    });
    if (!code) return redirect("/conta/seguranca/?contato=confirme");
    try {
      const { accountId, value } = await publicAccountContext();
      const client = await createClient();
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (error) return redirect("/conta/seguranca/?contato=confirme");
      await confirmContactChange(accountId, value, {}, async () => client);
      return clearAccountCookie(redirect("/conta/login/?contato=atualizado"));
    } catch {
      return redirect("/conta/seguranca/?contato=confirme");
    }
  }
  const login = (error: "confirmacao" | "vinculo" = "confirmacao") =>
    new NextResponse(null, {
      status: 303,
      headers: { Location: "/conta/login/?erro=" + error },
    });
  if (!code || !(await publicAuthMethods()).email) return login();

  try {
    const client = await createClient();
    const { error: exchangeError } = await client.auth.exchangeCodeForSession(code);
    if (exchangeError) return login();
    const proof = await providerProof(client);

    const previous = (await cookies()).get(publicCookie)?.value;
    const value = await createSupabaseAccountSession(proof, previous, "email");
    const response = new NextResponse(null, {
      status: 303,
      headers: { Location: "/conta/" },
    });
    response.cookies.set(publicCookie, value, publicCookieOptions);
    return response;
  } catch (error) {
    return login(error instanceof AppError && error.status === 409 ? "vinculo" : "confirmacao");
  }
}
