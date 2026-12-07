import { NextResponse } from "next/server";
import { z } from "zod";
import { failure } from "../../../../../src/lib/http";
import {
  jsonBody,
  requireCsrf,
  requireOrigin,
} from "../../../../../src/lib/security";
import { requireApiAdmin } from "../../../../../src/modules/authentication/context";
import { redactReport } from "../../../../../src/modules/reports/service";

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const { csrf, id, version } = z
      .object({
        csrf: z.string(),
        id: z.string(),
        version: z.coerce.number().int().positive(),
        confirmed: z.literal("true"),
      })
      .strict()
      .parse(await jsonBody(request));
    requireCsrf(context.token, csrf);
    return NextResponse.json(await redactReport(context.user.id, id, version));
  } catch (error) {
    return failure(error);
  }
}
