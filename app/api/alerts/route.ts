import { NextResponse } from "next/server";
import { createAlert } from "../../../src/modules/alerts/service";
import {
  AppError,
  jsonBody,
  requireOrigin,
  rateLimit,
  requestIdentity,
} from "../../../src/lib/security";
import { failure } from "../../../src/lib/http";
import { demoAlertsAvailable } from "../../../src/modules/privacy/config";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    if (!demoAlertsAvailable())
      throw new AppError(503, "Alertas de teste indisponíveis neste ambiente.");
    await rateLimit("alert", requestIdentity(request), 15);
    return NextResponse.json(await createAlert(await jsonBody(request)), {
      status: 202,
    });
  } catch (error) {
    return failure(error);
  }
}
