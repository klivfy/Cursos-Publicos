import { NextResponse } from "next/server";
import { z } from "zod";
import { alertToken } from "../../../../src/modules/alerts/service";
import {
  jsonBody,
  requireOrigin,
  rateLimit,
  requestIdentity,
} from "../../../../src/lib/security";
import { failure } from "../../../../src/lib/http";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    await rateLimit("alert-token", requestIdentity(request), 20);
    const body = z
      .object({ action: z.enum(["verify", "unsubscribe"]), token: z.string() })
      .strict()
      .parse(await jsonBody(request));
    return NextResponse.json(await alertToken(body.action, body.token));
  } catch (error) {
    return failure(error);
  }
}
