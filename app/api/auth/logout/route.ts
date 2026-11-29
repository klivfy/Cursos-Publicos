import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  logout,
  sessionCookie,
  cookieOptions,
} from "../../../../src/modules/authentication/service";
import {
  jsonBody,
  requireOrigin,
  requireCsrf,
} from "../../../../src/lib/security";
import { failure } from "../../../../src/lib/http";
import { z } from "zod";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const { csrf } = z
      .object({ csrf: z.string() })
      .parse(await jsonBody(request));
    const value = (await cookies()).get(sessionCookie)?.value || "";
    requireCsrf(value, csrf);
    await logout(value);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
    return response;
  } catch (error) {
    return failure(error);
  }
}
