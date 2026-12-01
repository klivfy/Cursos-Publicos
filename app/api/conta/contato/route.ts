import { z } from "zod";
import { failure } from "../../../../src/lib/http";
import { rateLimit } from "../../../../src/lib/security";
import { createClient } from "../../../../src/lib/supabase/server";
import { accountResponse, clearAccountCookie, publicAccountMutation } from "../../../../src/modules/public-account/http";
import { confirmContactChange, ContactFieldError, startContactChange } from "../../../../src/modules/public-account/contact";

export async function POST(request: Request) {
  try {
    const { accountId, value, input } = await publicAccountMutation(request);
    const { action, ...command } = z.object({ action: z.enum(["start", "confirm"]) }).loose().parse(input);
    await rateLimit("public-contact-" + action, accountId, action === "start" ? 5 : 10, 1800);
    if (action === "start")
      return accountResponse(await startContactChange(accountId, value, command, createClient), 202);
    return clearAccountCookie(accountResponse(await confirmContactChange(accountId, value, command, createClient)));
  } catch (error) {
    if (error instanceof ContactFieldError)
      return accountResponse({ error: error.message, field: error.field }, error.status);
    return failure(error);
  }
}
