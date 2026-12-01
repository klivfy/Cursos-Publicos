import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../../src/modules/authentication/context";
import { createUser } from "../../../../../src/modules/authentication/users";
import {
  jsonBody,
  requireCsrf,
  requireOrigin,
} from "../../../../../src/lib/security";
import { failure } from "../../../../../src/lib/http";

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const context = await requireApiAdmin();
    const { csrf, ...input } = z
      .object({
        csrf: z.string(),
        name: z.string(),
        email: z.string(),
        password: z.string(),
        role: z.enum(["OPERATOR", "EDITOR", "ADMIN"]),
      })
      .strict()
      .parse(await jsonBody(request));
    requireCsrf(context.token, csrf);
    const result = await createUser(context.user.id, input);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}
