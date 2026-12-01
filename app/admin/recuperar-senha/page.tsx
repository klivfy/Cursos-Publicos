import { accountMailMode } from "../../../src/modules/public-account/mail";
import { ActionForm } from "../components";

export default function RecoverAdminPassword() {
  const available = accountMailMode("admin") !== null;
  return (
    <section className="panel editorial">
      <h1>Recuperar senha administrativa</h1>
      {available ? (
        <ActionForm action="/api/auth/senha/recuperar/" refresh={false}>
          <label>
            E-mail administrativo
            <input name="email" type="email" autoComplete="email" maxLength={254} required />
          </label>
          <button className="btn">Solicitar link</button>
        </ActionForm>
      ) : (
        <p>A recuperação por e-mail está temporariamente indisponível. Procure a equipe responsável pelo portal.</p>
      )}
      <p><a href="/admin/login/">Voltar para entrar</a></p>
    </section>
  );
}
