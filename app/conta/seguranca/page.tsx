import Link from "next/link";
import { pendingContactChange } from "../../../src/modules/public-account/contact";
import { accountMailMode } from "../../../src/modules/public-account/mail";
import { publicAuthMethods } from "../../../src/modules/public-account/methods";
import { listSessions, readProfile } from "../../../src/modules/public-account/profile";
import { AccountScreen, loadAccount } from "../account-screen";
import { AccountTime } from "../dates";
import { ContactForm } from "./contact-form";
import { Sessions } from "./sessions";

export const metadata = { title: "Segurança | Curso Público" };

export default async function AccountSecurity({ searchParams }: { searchParams: Promise<{ contato?: string }> }) {
  const account = await loadAccount(async ({ accountId, value }) => {
    const profile = await readProfile(accountId, value);
    const [sessions, pending, methods] = await Promise.all([
      listSessions(accountId, value),
      pendingContactChange(accountId, value),
      profile.authProvider === "supabase" ? publicAuthMethods() : null,
    ]);
    return { profile, sessions, pending, methods };
  });
  if (!account) return <AccountScreen section="security" />;
  const { profile, sessions, pending, methods } = account.data;
  const { contato } = await searchParams;
  const localEmail = profile.authProvider === "local" && profile.canChangeLocalEmail && Boolean(accountMailMode());
  return <AccountScreen section="security" token={account.csrf}>
    <div className="account-stack">
      {contato === "confirme" && <p role="status" className="notice">Não foi possível concluir a troca pelo link. Confira se há outra confirmação no e-mail ou retome o pedido abaixo.</p>}
      <section className="panel account-stack" aria-labelledby="verified-contacts">
        <h2 id="verified-contacts">Contatos verificados</h2>
        <dl className="account-facts">
          <dt>E-mail</dt>
          <dd>{profile.email && profile.emailVerifiedAt
            ? <>{profile.email} <span className="fine">· Verificado em <AccountTime value={profile.emailVerifiedAt.toISOString()} /></span></>
            : "Nenhum e-mail verificado"}</dd>
          <dt>Telefone</dt>
          <dd>{profile.phone && profile.phoneVerifiedAt
            ? <>{profile.phone} <span className="fine">· Verificado em <AccountTime value={profile.phoneVerifiedAt.toISOString()} /></span></>
            : "Nenhum telefone verificado"}</dd>
        </dl>
        {localEmail && <Link href="/conta/recuperar/">Recuperar ou redefinir senha</Link>}
      </section>
      <section className="panel account-stack" aria-labelledby="change-contact">
        <h2 id="change-contact">Alterar contato</h2>
        {localEmail || methods?.email || methods?.phone || pending
          ? <ContactForm csrf={account.csrf} email={localEmail || Boolean(methods?.email)}
              phone={Boolean(methods?.phone)} localEmail={localEmail} initialPending={pending} />
          : <p>A alteração de contato está temporariamente indisponível.</p>}
      </section>
      <Sessions csrf={account.csrf} initialSessions={sessions.map((item) => ({
        ...item, createdAt: item.createdAt.toISOString(), expiresAt: item.expiresAt.toISOString(),
      }))} />
    </div>
  </AccountScreen>;
}
