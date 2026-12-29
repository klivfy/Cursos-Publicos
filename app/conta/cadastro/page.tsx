import { PublicChrome } from "../../public-site/page-chrome";
import { AccountForm } from "../form";
import { accountMailMode } from "../../../src/modules/public-account/mail";
import { publicAuthMethods } from "../../../src/modules/public-account/methods";
import { SupabaseLogin } from "../supabase-login";
export const dynamic = "force-dynamic";
export const metadata = { title: "Criar conta | Curso Público" };
export default async function Cadastro() {
  const mode = accountMailMode();
  const methods = await publicAuthMethods();
  const signup = methods.signup && (methods.email || methods.phone);
  return (
    <PublicChrome section="conta">
    <div className="wrap page account-entry">
      <h1>Criar conta</h1>
      {signup && <SupabaseLogin {...methods} />}
      {(!signup || mode) && <p>
        {mode === "local"
          ? "Use um endereço terminado em @example.test. O link de confirmação ficará na caixa local."
          : mode === "smtp"
            ? "Enviaremos um link para confirmar seu e-mail e definir a senha."
            : "O cadastro está temporariamente indisponível."}
      </p>}
      {mode && (
        <AccountForm action="/api/conta/cadastro/">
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
          <button className="btn">Enviar confirmação</button>
        </AccountForm>
      )}
      <p>
        <a href="/conta/login/">Já tenho conta</a>
      </p>
      <a href="/cursos/">Voltar ao catálogo</a>
    </div>
    </PublicChrome>
  );
}
