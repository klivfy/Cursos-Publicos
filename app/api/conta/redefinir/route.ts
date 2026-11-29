import { NextResponse } from "next/server";
import { failure } from "../../../../src/lib/http";
import {
  jsonBody,
  requireOrigin,
  rateLimit,
  requestIdentity,
} from "../../../../src/lib/security";
import { resetPassword } from "../../../../src/modules/public-account/service";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    await rateLimit(
      "public-reset-submit-network",
      requestIdentity(request),
      30,
    );
    return NextResponse.json(await resetPassword(await jsonBody(request)));
  } catch (error) {
    return failure(error);
  }
}
