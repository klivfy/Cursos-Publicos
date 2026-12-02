import { z } from "zod";
import { failure } from "../../../../../src/lib/http";
import { accountResponse, publicAccountMutation } from "../../../../../src/modules/public-account/http";
import { exportOwnAccount } from "../../../../../src/modules/public-account/privacy";

export async function POST(request: Request) {
  try {
    const { accountId, value, input } = await publicAccountMutation(request);
    z.strictObject({}).parse(input);
    const response = accountResponse(await exportOwnAccount(accountId, value));
    response.headers.set("Content-Disposition", 'attachment; filename="curso-publico-conta.json"');
    return response;
  } catch (error) {
    return failure(error);
  }
}
