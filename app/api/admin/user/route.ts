import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin } from "../../../../src/modules/authentication/context";
import { updateUser } from "../../../../src/modules/authentication/users";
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
        role: z.enum(["OPERATOR", "EDITOR", "ADMIN"]),
        active: z.enum(["true", "false"]),
      })
      .strict()
      .parse(await jsonBody(request));
    requireCsrf(context.token, input.csrf);
    return NextResponse.json(
      await updateUser(context.user.id, {
        ...input,
        active: input.active === "true",
      }),
    );
  } catch (error) {
    return failure(error);
  }
}
