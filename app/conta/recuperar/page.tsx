import { AccountForm } from "../form";
import { accountMailMode } from "../../../src/modules/public-account/mail";
export const dynamic = "force-dynamic";
export default function Recuperar() {
  const enabled = accountMailMode() !== null;
  return (
    <main className="wrap page">
      <h1>Recuperar acesso</h1>
      <p>
        {enabled
          ? "Informe o e-mail usado para criar sua conta."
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
      <p>
        <a href="/conta/login/">Voltar para entrar</a>
      </p>
      <a href="/cursos/">Voltar ao catálogo</a>
    </main>
  );
}
