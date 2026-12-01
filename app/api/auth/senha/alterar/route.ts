import { NextResponse } from "next/server";
import { z } from "zod";
import { failure } from "../../../../../src/lib/http";
import { jsonBody, requireCsrf, requireOrigin } from "../../../../../src/lib/security";
import { requireApiAdmin } from "../../../../../src/modules/authentication/context";
import { changeAdminPassword } from "../../../../../src/modules/authentication/password";
import { cookieOptions, sessionCookie } from "../../../../../src/modules/authentication/service";

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const { csrf, ...input } = z.object({
      csrf: z.string(),
      currentPassword: z.string(),
      password: z.string(),
    }).strict().parse(await jsonBody(request));
    requireCsrf(context.token, csrf);
    await changeAdminPassword(context.user.id, context.token, input);
    const response = NextResponse.json({ message: "Senha atualizada." });
    response.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
    return response;
  } catch (error) {
    return failure(error);
  }
}
