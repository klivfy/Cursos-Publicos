import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../../../src/modules/authentication/context";
import { exportEditorialBatch } from "../../../../../../src/modules/editorial/batches";
import { editorialBatchCsv } from "../../../../../../src/modules/editorial/batch-export";
import { failure } from "../../../../../../src/lib/http";
import { rateLimit } from "../../../../../../src/lib/security";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await requireApiAdmin();
    await rateLimit("editorial-batch-export", context.user.id, 15, 60);
    const { id } = await params;
    const format = z.enum(["csv", "json"]).parse(new URL(request.url).searchParams.get("format") ?? "csv");
    const report = await exportEditorialBatch(context.user.id, id);
    const headers = {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="lote-editorial.${format}"`,
      "X-Content-Type-Options": "nosniff",
    };
    if (format === "json") return NextResponse.json(report, { headers });
    return new NextResponse(editorialBatchCsv(report), {
      headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" },
    });
  } catch (error) {
    return failure(error);
  }
}
