import { readProfile } from "../../../src/modules/public-account/profile";
import { AccountScreen, loadAccount } from "../account-screen";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Perfil | Curso Público" };

export default async function AccountProfile() {
  const account = await loadAccount(({ accountId, value }) => readProfile(accountId, value));
  return <AccountScreen section="profile" token={account?.csrf}>
    {account && <ProfileForm csrf={account.csrf} name={account.data.name ?? ""} preferences={account.data.alertPreferences} />}
  </AccountScreen>;
}
