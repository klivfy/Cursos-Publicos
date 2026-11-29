import { NextResponse } from "next/server";
import { z } from "zod";
import { failure } from "../../../../../src/lib/http";
import {
  jsonBody,
  requireCsrf,
  requireOrigin,
} from "../../../../../src/lib/security";
import { requireApiAdmin } from "../../../../../src/modules/authentication/context";
import {
  createManualDraft,
  manualDraftSchema,
} from "../../../../../src/modules/editorial/manual";

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const { csrf, ...data } = manualDraftSchema
      .extend({ csrf: z.string() })
      .parse(await jsonBody(request));
    requireCsrf(context.token, csrf);
    return NextResponse.json(await createManualDraft(context.user.id, data), {
      status: 201,
    });
  } catch (error) {
    return failure(error);
  }
}
