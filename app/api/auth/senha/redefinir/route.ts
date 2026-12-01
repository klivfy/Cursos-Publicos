import { NextResponse } from "next/server";
import { failure } from "../../../../../src/lib/http";
import { jsonBody, rateLimit, requestIdentity, requireOrigin } from "../../../../../src/lib/security";
import { resetAdminPassword } from "../../../../../src/modules/authentication/password";
import { cookieOptions, sessionCookie } from "../../../../../src/modules/authentication/service";

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    await rateLimit("admin-reset-submit-network", requestIdentity(request), 30);
    await resetAdminPassword(await jsonBody(request));
    const response = NextResponse.json({ message: "Senha atualizada." });
    response.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
    return response;
  } catch (error) {
    return failure(error);
  }
}
