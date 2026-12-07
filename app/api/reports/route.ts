import { NextResponse } from "next/server";
import { createReport } from "../../../src/modules/reports/service";
import {
  AppError,
  jsonBody,
  requireOrigin,
  rateLimit,
  requestIdentity,
} from "../../../src/lib/security";
import { failure } from "../../../src/lib/http";
import { reportsAvailable } from "../../../src/modules/privacy/config";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    if (!reportsAvailable())
      throw new AppError(503, "O recebimento de relatos está indisponível.");
    await rateLimit("report", requestIdentity(request), 20);
    return NextResponse.json(await createReport(await jsonBody(request)), {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return failure(error);
  }
}
