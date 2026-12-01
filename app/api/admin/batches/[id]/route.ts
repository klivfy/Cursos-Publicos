import { NextResponse } from "next/server";
import { requireApiAdmin } from "../../../../../src/modules/authentication/context";
import { getBatch } from "../../../../../src/modules/editorial/batches";
import { failure } from "../../../../../src/lib/http";
import { rateLimit } from "../../../../../src/lib/security";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await requireApiAdmin();
    await rateLimit("editorial-batch-status", context.user.id, 240, 60);
    const { id } = await params;
    const page = new URL(request.url).searchParams.get("page") ?? 1;
    return NextResponse.json(await getBatch(context.user.id, id, page));
  } catch (error) {
    return failure(error);
  }
}
