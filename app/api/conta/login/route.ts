import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { failure } from "../../../../src/lib/http";
import {
  jsonBody,
  requireOrigin,
  rateLimit,
  requestIdentity,
} from "../../../../src/lib/security";
import {
  login,
  publicCookie,
  publicCookieOptions,
} from "../../../../src/modules/public-account/service";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    await rateLimit("public-login-network", requestIdentity(request), 40);
    const value = await login(
      await jsonBody(request),
      (await cookies()).get(publicCookie)?.value,
    );
    const response = NextResponse.json({ message: "Entrada realizada." });
    response.cookies.set(publicCookie, value, publicCookieOptions);
    return response;
  } catch (error) {
    return failure(error);
  }
}
