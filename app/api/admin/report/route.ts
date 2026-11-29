import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../src/modules/authentication/context";
import { resolveReport } from "../../../../src/modules/reports/service";
import {
  jsonBody,
  requireOrigin,
  requireCsrf,
} from "../../../../src/lib/security";
import { failure } from "../../../../src/lib/http";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const input = z
      .object({
        csrf: z.string(),
        id: z.string(),
        status: z.string(),
        note: z.string(),
      })
      .strict()
      .parse(await jsonBody(request));
    requireCsrf(context.token, input.csrf);
    return NextResponse.json(await resolveReport(context.user.id, input));
  } catch (error) {
    return failure(error);
  }
}
