import { after, NextResponse } from "next/server";
import { failure } from "../../../../../src/lib/http";
import { jsonBody, rateLimit, requestIdentity, requireOrigin } from "../../../../../src/lib/security";
import { requestAdminPasswordReset } from "../../../../../src/modules/authentication/password";

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    await rateLimit("admin-reset-request-network", requestIdentity(request), 20, 3600);
    return NextResponse.json(await requestAdminPasswordReset(await jsonBody(request), after));
  } catch (error) {
    return failure(error);
  }
}
