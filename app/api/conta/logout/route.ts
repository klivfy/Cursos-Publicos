import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { database } from "../../../../src/lib/database";
import { failure } from "../../../../src/lib/http";
import { createClient } from "../../../../src/lib/supabase/server";
import {
  digest,
  jsonBody,
  requireCsrf,
  requireOrigin,
} from "../../../../src/lib/security";
import {
  publicCookie,
  publicCookieOptions,
} from "../../../../src/modules/public-account/service";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const { csrf } = z
      .object({ csrf: z.string() })
      .strict()
      .parse(await jsonBody(request));
    const value = (await cookies()).get(publicCookie)?.value;
    if (value) {
      requireCsrf(value, csrf);
      await database().publicAccountSession.deleteMany({
        where: { tokenHash: digest(value) },
      });
    }
    try {
      await (await createClient()).auth.signOut();
    } catch {
      // A saída da sessão própria continua mesmo se o provedor estiver indisponível.
    }
    const response = NextResponse.json({ message: "Sessão encerrada." });
    response.cookies.set(publicCookie, "", {
      ...publicCookieOptions,
      maxAge: 0,
    });
    return response;
  } catch (error) {
    return failure(error);
  }
}
