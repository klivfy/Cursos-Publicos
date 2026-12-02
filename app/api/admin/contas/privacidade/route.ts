import { failure } from "../../../../../src/lib/http";
import { requireApiAdmin } from "../../../../../src/modules/authentication/context";
import { accountResponse } from "../../../../../src/modules/public-account/http";
import { privacyInbox } from "../../../../../src/modules/public-account/privacy";

export async function GET(request: Request) {
  try {
    const { user } = await requireApiAdmin();
    return accountResponse(await privacyInbox(user.id, new URL(request.url).searchParams.get("p") ?? "1"));
  } catch (error) {
    return failure(error);
  }
}
