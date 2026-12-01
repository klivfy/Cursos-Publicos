import { failure } from "../../../../src/lib/http";
import { accountResponse, clearAccountCookie, publicAccountContext, publicAccountMutation } from "../../../../src/modules/public-account/http";
import { listSessions, revokeSessions } from "../../../../src/modules/public-account/profile";

export async function GET() {
  try {
    const { accountId, value } = await publicAccountContext();
    return accountResponse({ sessions: await listSessions(accountId, value) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const { accountId, value, input } = await publicAccountMutation(request);
    const result = await revokeSessions(accountId, value, input);
    const response = accountResponse(result);
    return result.currentRevoked ? clearAccountCookie(response) : response;
  } catch (error) {
    return failure(error);
  }
}
