import { cookies } from "next/headers";
import { clearAuthCookiesAtScopes } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { z } from "zod";
import { database } from "../../../../src/lib/database";
import { failure } from "../../../../src/lib/http";
import { createClient } from "../../../../src/lib/supabase/server";
import { configuredSupabase } from "../../../../src/lib/supabase/config";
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
    const cookieStore = await cookies();
    const value = cookieStore.get(publicCookie)?.value;
    if (value) {
      requireCsrf(value, csrf);
      await database().publicAccountSession.deleteMany({
        where: { tokenHash: digest(value) },
      });
    }
    const config = configuredSupabase();
    if (config) {
      const storageKey = `sb-${new URL(config.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
      const cookieList = cookieStore.getAll();
      if (cookieList.some(({ name }) => name === storageKey || name.startsWith(storageKey + "."))) {
        try {
          await (await createClient()).auth.signOut();
        } catch {
          // A sessão local já foi removida.
        }
      }
      for (const key of [storageKey, storageKey + "-code-verifier"])
        await clearAuthCookiesAtScopes({
          storageKey: key, scopes: [{ path: "/" }],
          getAll: () => cookieList,
          setAll: (items) => {
            for (const { name, value, options } of items) cookieStore.set(name, value, options);
          },
        });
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
