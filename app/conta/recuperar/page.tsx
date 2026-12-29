import { PublicChrome } from "../../public-site/page-chrome";
import { AccountForm } from "../form";
import { accountMailMode } from "../../../src/modules/public-account/mail";
import { publicAuthMethods } from "../../../src/modules/public-account/methods";
export const dynamic = "force-dynamic";
export const metadata = { title: "Recuperar acesso | Curso Público" };
export default async function Recuperar() {
  const enabled = accountMailMode() !== null;
  const methods = await publicAuthMethods();
  const passwordless = methods.email || methods.phone;
  return (
    <PublicChrome section="conta">
    <div className="wrap page account-entry">
      <h1>Recuperar acesso</h1>
      <p>
        {enabled
          ? "Se você já entra com senha, informe o e-mail da conta."
          : "A recuperação de senha está temporariamente indisponível."}
      </p>
      {enabled && (
        <AccountForm action="/api/conta/recuperar/">
          <label>
            E-mail
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <button className="btn">Solicitar link</button>
        </AccountForm>
      )}
      {passwordless && (
        <p>Se costuma entrar sem senha, solicite um novo acesso pela tela de entrada usando seu contato cadastrado.</p>
      )}
      <p>
        <a href="/conta/login/">Voltar para entrar</a>
      </p>
      <a href="/cursos/">Voltar ao catálogo</a>
    </div>
    </PublicChrome>
  );
}
