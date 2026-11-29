import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../src/modules/authentication/context";
import { updateSource } from "../../../../src/modules/sources/service";
import {
  jsonBody,
  requireOrigin,
  requireCsrf,
} from "../../../../src/lib/security";
import { failure } from "../../../../src/lib/http";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const input = z
      .object({
        csrf: z.string(),
        id: z.string(),
        active: z.enum(["true", "false"]),
        collectionAllowed: z.enum(["true", "false"]),
        collectionFrequency: z.string(),
      })
      .strict()
      .parse(await jsonBody(request));
    requireCsrf(context.token, input.csrf);
    return NextResponse.json(
      await updateSource(context.user.id, {
        ...input,
        active: input.active === "true",
        collectionAllowed: input.collectionAllowed === "true",
      }),
    );
  } catch (error) {
    return failure(error);
  }
}
