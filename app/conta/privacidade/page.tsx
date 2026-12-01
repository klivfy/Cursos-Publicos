import { privacyRequests } from "../../../src/modules/public-account/privacy";
import { AccountScreen, loadAccount } from "../account-screen";
import { PrivacyControls } from "./privacy-controls";

export const metadata = { title: "Privacidade | Curso Público" };

export default async function AccountPrivacy() {
  const account = await loadAccount(({ accountId, value }) => privacyRequests(accountId, value));
  return <AccountScreen section="privacy" token={account?.csrf}>
    {account && <PrivacyControls csrf={account.csrf} initialRequests={Array.isArray(account.data)
      ? account.data.map((entry) => ({ ...entry, createdAt: entry.createdAt.toISOString() })) : []} />}
  </AccountScreen>;
}
