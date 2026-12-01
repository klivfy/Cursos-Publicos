import Link from "next/link";
import { demoAlertsAvailable } from "../../src/modules/privacy/config";
import { readProfile } from "../../src/modules/public-account/profile";
import { AccountScreen, loadAccount } from "./account-screen";

export const metadata = { title: "Minha conta | Curso Público" };

export default async function Conta() {
  const account = await loadAccount(({ accountId, value }) => readProfile(accountId, value));
  if (!account) return <AccountScreen section="summary" />;
  const { data } = account;
  return <AccountScreen section="summary" token={account.csrf}>
    {data.name && <p className="lead">Olá, {data.name}.</p>}
    <div className="account-summary">
      <section className="panel" aria-labelledby="account-profile">
        <h2 id="account-profile">Seu perfil</h2>
        <p>{data.name ? "Edite seu nome e suas preferências de alertas." : "Adicione seu nome e personalize suas preferências de alertas."}</p>
        <Link href="/conta/perfil/">Editar perfil</Link>
      </section>
      <section className="panel" aria-labelledby="account-access">
        <h2 id="account-access">Segurança</h2>
        <p>Confira seus contatos verificados e encerre sessões da conta.</p>
        <Link href="/conta/seguranca/">Gerenciar acesso</Link>
      </section>
      <section className="panel" aria-labelledby="account-data">
        <h2 id="account-data">Privacidade</h2>
        <p>Baixe uma cópia dos seus dados ou solicite a exclusão da conta.</p>
        <Link href="/conta/privacidade/">Gerenciar dados</Link>
      </section>
    </div>
    <nav className="account-nav account-shortcuts" aria-label="Atalhos">
      <Link href="/favoritos/">Ver meus favoritos</Link>
      <Link href="/conta/perfil/#preferencias">Preferências de alertas</Link>
      {demoAlertsAvailable() && <Link href="/alertas/">Alertas do catálogo</Link>}
      <Link href="/cursos/">Voltar ao catálogo</Link>
    </nav>
  </AccountScreen>;
}
