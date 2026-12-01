import { failure } from "../../../../src/lib/http";
import { csrf } from "../../../../src/lib/security";
import { accountResponse, publicAccountContext, publicAccountMutation } from "../../../../src/modules/public-account/http";
import { readProfile } from "../../../../src/modules/public-account/profile";

export async function GET() {
  try {
    const { accountId, value } = await publicAccountContext();
    return accountResponse({ profile: await readProfile(accountId, value), csrf: csrf(value) });
  } catch (error) {
    return failure(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { accountId, value, input } = await publicAccountMutation(request);
    return accountResponse({ profile: await readProfile(accountId, value, input) });
  } catch (error) {
    return failure(error);
  }
}
