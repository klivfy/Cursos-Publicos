import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../../../src/modules/authentication/context";
import { cancelBatch } from "../../../../../../src/modules/editorial/batches";
import { failure } from "../../../../../../src/lib/http";
import { jsonBody, rateLimit, requireCsrf, requireOrigin } from "../../../../../../src/lib/security";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const { csrf, ...input } = z.object({ csrf: z.string() }).passthrough().parse(await jsonBody(request));
    requireCsrf(context.token, csrf);
    await rateLimit("editorial-batch-cancel", context.user.id, 12);
    const { id } = await params;
    return NextResponse.json(await cancelBatch(context.user.id, id, input));
  } catch (error) {
    return failure(error);
  }
}
