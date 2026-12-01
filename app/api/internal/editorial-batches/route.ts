import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { failure } from "../../../../src/lib/http";
import { AppError, digest } from "../../../../src/lib/security";
import { checkBatchWorker, runBatchSegment } from "../../../../src/modules/editorial/batch-worker";

// Keep the route's statically analyzed limit aligned with batchFunctionDurationSeconds.
export const maxDuration = 30;
export const dynamic = "force-dynamic";

function authorize(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32)
    throw new AppError(503, "Executor editorial indisponível.");
  const authorization = request.headers.get("authorization") || "";
  if (!timingSafeEqual(Buffer.from(digest(authorization)), Buffer.from(digest("Bearer " + secret))))
    throw new AppError(401, "Acesso negado.");
}

export async function HEAD(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    authorize(request);
    await checkBatchWorker();
    return new Response(null, { status: 204, headers: { ...headers, "X-Editorial-Worker": "ready" } });
  } catch (error) {
    return new Response(null, { status: error instanceof AppError ? error.status : 503, headers });
  }
}

export async function GET(request: Request) {
  try {
    authorize(request);
    return NextResponse.json(await runBatchSegment(), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return failure(error);
  }
}
