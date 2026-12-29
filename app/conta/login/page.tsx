import { PublicChrome } from "../../public-site/page-chrome";
import { AccountForm } from "../form";
import { SupabaseLogin } from "../supabase-login";
import { accountMailMode } from "../../../src/modules/public-account/mail";
import { publicAuthMethods } from "../../../src/modules/public-account/methods";
export const dynamic = "force-dynamic";
export const metadata = { title: "Entrar | Curso Público" };
export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string; contato?: string; sessao?: string }> }) {
  const methods = await publicAuthMethods();
  const passwordless = methods.email || methods.phone;
  const mail = accountMailMode();
  const { erro: error, contato, sessao } = await searchParams;
  return (
    <PublicChrome section="conta">
    <div className="wrap page account-entry">
      <h1>Entrar</h1>
      {contato === "atualizado" && <p className="notice" role="status">Contato atualizado. Entre novamente para continuar.</p>}
      {sessao === "encerrada" && <p className="notice" role="status">Sessão encerrada.</p>}
      {error === "confirmacao" && <p className="formmsg error" role="alert">Não foi possível confirmar o acesso. Abra o link no mesmo navegador em que pediu o envio ou solicite outro link.</p>}
      {error === "vinculo" && <p className="formmsg error" role="alert">Já existe uma conta para este contato. Entre com o método anterior ou fale com a equipe do portal.</p>}
      {passwordless && <SupabaseLogin {...methods} />}
      {passwordless && <hr />}
      <h2>Entrar com senha</h2>
      <AccountForm action="/api/conta/login/" redirect="/conta/">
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
        <label>
          Senha
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </label>
        <button className="btn">Entrar</button>
      </AccountForm>
      {(mail || passwordless) && <p>
        <a href="/conta/recuperar/">{mail ? "Esqueci minha senha" : "Problemas para entrar?"}</a>
      </p>}
      {(mail || (passwordless && methods.signup)) && <p>
        <a href="/conta/cadastro/">Criar conta</a>
      </p>}
      <a href="/cursos/">Voltar ao catálogo</a>
    </div>
    </PublicChrome>
  );
}
