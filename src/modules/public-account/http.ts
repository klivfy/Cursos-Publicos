import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonBody, requireCsrf, requireOrigin } from "../../lib/security";
import { expiredAccountSession } from "./account-session";
import { publicCookie, publicCookieOptions, session } from "./service";

const headers = { "Cache-Control": "private, no-store" };

export function accountResponse(data: unknown, status = 200) {
  return NextResponse.json(data, { headers, status });
}

export function clearAccountCookie(response: NextResponse) {
  response.cookies.set(publicCookie, "", { ...publicCookieOptions, maxAge: 0 });
  return response;
}

export async function publicAccountContext() {
  const value = (await cookies()).get(publicCookie)?.value;
  const account = await session(value);
  if (!account || !value) throw expiredAccountSession();
  return { accountId: account.id, value };
}

export async function publicAccountMutation(request: Request) {
  requireOrigin(request);
  const context = await publicAccountContext();
  const { csrf, ...input } = z.object({ csrf: z.string() }).loose().parse(await jsonBody(request));
  requireCsrf(context.value, csrf);
  return { ...context, input };
}
