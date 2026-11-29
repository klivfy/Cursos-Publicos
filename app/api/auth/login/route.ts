import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  authenticate,
  cookieOptions,
  sessionCookie,
} from "../../../../src/modules/authentication/service";
import {
  jsonBody,
  requireOrigin,
  rateLimit,
  requestIdentity,
} from "../../../../src/lib/security";
import { failure } from "../../../../src/lib/http";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    await rateLimit("login-network", requestIdentity(request), 40);
    const jar = await cookies();
    const value = await authenticate(
      await jsonBody(request),
      jar.get(sessionCookie)?.value,
    );
    const response = NextResponse.json({ ok: true });
    response.cookies.set(sessionCookie, value, cookieOptions);
    return response;
  } catch (error) {
    return failure(error);
  }
}
