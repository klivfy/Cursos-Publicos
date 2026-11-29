import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../src/modules/authentication/context";
import { importSource } from "../../../../src/modules/imports/service";
import {
  jsonBody,
  requireOrigin,
  requireCsrf,
  rateLimit,
} from "../../../../src/lib/security";
import { failure } from "../../../../src/lib/http";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const input = z
      .object({
        csrf: z.string(),
        key: z.string().min(1).max(100),
        dryRun: z.enum(["true", "false"]),
        confirmed: z.literal("true"),
      })
      .strict()
      .parse(await jsonBody(request));
    requireCsrf(context.token, input.csrf);
    await rateLimit("import", context.user.id, 30);
    return NextResponse.json(
      await importSource(context.user.id, input.key, input.dryRun === "true"),
    );
  } catch (error) {
    return failure(error);
  }
}
