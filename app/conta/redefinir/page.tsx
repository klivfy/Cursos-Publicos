import { PublicChrome } from "../../public-site/page-chrome";
import { AccountForm } from "../form";
export const dynamic = "force-dynamic";
export const metadata = { title: "Redefinir senha | Curso Público", robots: { index: false, follow: false } };
export default function Redefinir() {
  return (
    <PublicChrome section="conta">
    <div className="wrap page account-entry">
      <h1>Redefinir senha</h1>
      <p>
        Escolha uma senha com pelo menos 14 caracteres. Ao salvar, você sairá da
        conta em todos os dispositivos.
      </p>
      <AccountForm action="/api/conta/redefinir/" fragment>
        <label>
          Nova senha
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={14}
            maxLength={128}
            required
          />
        </label>
        <button className="btn">Redefinir senha</button>
      </AccountForm>
      <p>
        <a href="/conta/login/">Entrar</a>
      </p>
      <a href="/conta/recuperar/">Solicitar outro link</a>
    </div>
    </PublicChrome>
  );
}
