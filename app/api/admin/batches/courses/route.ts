import { NextResponse } from "next/server";
import { requireApiAdmin } from "../../../../../src/modules/authentication/context";
import { listBatchCourses } from "../../../../../src/modules/editorial/batches";
import { failure } from "../../../../../src/lib/http";
import { rateLimit } from "../../../../../src/lib/security";

export async function GET(request: Request) {
  try {
    const context = await requireApiAdmin();
    await rateLimit("editorial-batch-courses", context.user.id, 90, 60);
    const query = new URL(request.url).searchParams;
    return NextResponse.json(await listBatchCourses(context.user.id, {
      scope: { kind: query.get("kind"), value: query.get("value") },
      q: query.get("q") || undefined,
      sourceId: query.get("sourceId") || undefined,
      status: query.get("status") || undefined,
    }, query.get("page") ?? 1));
  } catch (error) {
    return failure(error);
  }
}
