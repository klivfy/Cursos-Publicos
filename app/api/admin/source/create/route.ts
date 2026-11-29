import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../../src/modules/authentication/context";
import { createSource } from "../../../../../src/modules/sources/service";
import {
  jsonBody,
  requireOrigin,
  requireCsrf,
} from "../../../../../src/lib/security";
import { failure } from "../../../../../src/lib/http";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const { csrf, ...data } = z
      .object({
        csrf: z.string(),
        key: z.string(),
        name: z.string(),
        institutionId: z.string(),
        type: z.string(),
        baseUrl: z.string(),
        termsUrl: z.string(),
      })
      .strict()
      .parse(await jsonBody(request));
    requireCsrf(context.token, csrf);
    return NextResponse.json(await createSource(context.user.id, data));
  } catch (error) {
    return failure(error);
  }
}
