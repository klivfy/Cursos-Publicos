import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../src/modules/authentication/context";
import { resolveReport } from "../../../../src/modules/reports/service";
import {
  AppError,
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
        version: z.coerce.number().int().positive(),
        courseVersion: z.coerce.number().int().positive(),
        confirmed: z.literal("true").optional(),
      })
      .strict()
      .parse(await jsonBody(request));
    const { csrf, confirmed, ...decision } = input;
    requireCsrf(context.token, csrf);
    if ((decision.status === "EXPIRE_COURSE" || decision.status === "WITHDRAW_COURSE") && !confirmed)
      throw new AppError(400, "Confirme a alteração no catálogo.");
    return NextResponse.json(await resolveReport(context.user.id, decision));
  } catch (error) {
    return failure(error);
  }
}
