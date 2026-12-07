import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { failure } from "../../../../src/lib/http";
import { AppError, digest } from "../../../../src/lib/security";
import { runDueCollection } from "../../../../src/modules/imports/scheduler";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || secret.length < 32)
      throw new AppError(503, "Executor de coletas indisponível.");
    const header = request.headers.get("authorization") ?? "";
    if (!timingSafeEqual(Buffer.from(digest(header)), Buffer.from(digest("Bearer " + secret))))
      throw new AppError(401, "Acesso negado.");
    const result = await runDueCollection();
    return NextResponse.json(result, {
      status: result.outcome === "failed" || result.outcome === "partial" ? 502 : 200,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return failure(error);
  }
}
