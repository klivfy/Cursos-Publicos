import { NextResponse } from "next/server";
import { z } from "zod";
import { failure } from "../../../../../src/lib/http";
import {
  jsonBody,
  requireCsrf,
  requireOrigin,
} from "../../../../../src/lib/security";
import { requireApiAdmin } from "../../../../../src/modules/authentication/context";
import { handleAlertRequest } from "../../../../../src/modules/privacy/alert-request";

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const { csrf, ...input } = z
      .object({ csrf: z.string() })
      .loose()
      .parse(await jsonBody(request));
    requireCsrf(context.token, csrf);
    return NextResponse.json(await handleAlertRequest(context.user.id, input));
  } catch (error) {
    return failure(error);
  }
}
