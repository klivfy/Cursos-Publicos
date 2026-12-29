import { PublicChrome } from "../../public-site/page-chrome";
import { AccountForm } from "../form";
export const dynamic = "force-dynamic";
export const metadata = { title: "Confirmar conta | Curso Público", robots: { index: false, follow: false } };
export default function Confirmar() {
  return (
    <PublicChrome section="conta">
    <div className="wrap page account-entry">
      <h1>Confirmar conta</h1>
      <p>Escolha uma senha com pelo menos 14 caracteres.</p>
      <AccountForm action="/api/conta/confirmar/" fragment>
        <label>
          Nome de exibição (opcional)
          <input name="name" autoComplete="name" maxLength={100} />
        </label>
        <label>
          Senha
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={14}
            maxLength={128}
            required
          />
        </label>
        <button className="btn">Confirmar conta</button>
      </AccountForm>
      <a href="/conta/login/">Entrar</a>
    </div>
    </PublicChrome>
  );
}
