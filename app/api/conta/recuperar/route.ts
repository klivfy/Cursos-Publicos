import { NextResponse } from "next/server";
import { failure } from "../../../../src/lib/http";
import {
  jsonBody,
  requireOrigin,
  rateLimit,
  requestIdentity,
} from "../../../../src/lib/security";
import { requestReset } from "../../../../src/modules/public-account/service";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    await rateLimit(
      "public-reset-request-network",
      requestIdentity(request),
      20,
      3600,
    );
    return NextResponse.json(await requestReset(await jsonBody(request)));
  } catch (error) {
    return failure(error);
  }
}
