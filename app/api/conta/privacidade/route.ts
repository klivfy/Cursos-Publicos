import { failure } from "../../../../src/lib/http";
import { accountResponse, publicAccountContext, publicAccountMutation } from "../../../../src/modules/public-account/http";
import { privacyRequests } from "../../../../src/modules/public-account/privacy";

export async function GET() {
  try {
    const { accountId, value } = await publicAccountContext();
    return accountResponse({ requests: await privacyRequests(accountId, value) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const { accountId, value, input } = await publicAccountMutation(request);
    return accountResponse({ request: await privacyRequests(accountId, value, input) }, 202);
  } catch (error) {
    return failure(error);
  }
}
