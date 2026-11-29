import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { failure } from "../../../../src/lib/http";
import {
  AppError,
  csrf,
  jsonBody,
  requireCsrf,
  requireOrigin,
} from "../../../../src/lib/security";
import {
  changeFavorites,
  favoriteSlugs,
} from "../../../../src/modules/public-account/favorites";
import {
  publicCookie,
  session,
} from "../../../../src/modules/public-account/service";

export async function GET() {
  try {
    const value = (await cookies()).get(publicCookie)?.value;
    const account = await session(value);
    if (!account || !value)
      throw new AppError(401, "Entre novamente para continuar.");
    return NextResponse.json({
      slugs: await favoriteSlugs(account.id),
      csrf: csrf(value),
    });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const value = (await cookies()).get(publicCookie)?.value;
    const account = await session(value);
    if (!account || !value)
      throw new AppError(401, "Entre novamente para continuar.");
    const { csrf, ...command } = z
      .object({ csrf: z.string() })
      .loose()
      .parse(await jsonBody(request));
    requireCsrf(value, csrf);
    return NextResponse.json({
      slugs: await changeFavorites(account.id, value, command),
    });
  } catch (error) {
    return failure(error);
  }
}
