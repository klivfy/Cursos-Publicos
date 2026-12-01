import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../src/modules/authentication/context";
import { confirmBatch } from "../../../../src/modules/editorial/batches";
import { failure } from "../../../../src/lib/http";
import { jsonBody, rateLimit, requireCsrf, requireOrigin } from "../../../../src/lib/security";

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const { csrf, ...input } = z.object({ csrf: z.string() }).passthrough().parse(await jsonBody(request));
    requireCsrf(context.token, csrf);
    await rateLimit("editorial-batch-confirm", context.user.id, 12);
    return NextResponse.json(await confirmBatch(context.user.id, input), { status: 202 });
  } catch (error) {
    return failure(error);
  }
}
