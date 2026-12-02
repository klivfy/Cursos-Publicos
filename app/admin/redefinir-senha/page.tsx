import { ActionForm } from "../components";

export default function ResetAdminPassword() {
  return (
    <section className="panel editorial">
      <h1>Redefinir senha administrativa</h1>
      <p>Use pelo menos 14 caracteres. Ao salvar, as sessões administrativas serão encerradas em todos os dispositivos.</p>
      <ActionForm action="/api/auth/senha/redefinir/" readLinkToken redirect="/admin/login/?senha=atualizada">
        <label>
          Nova senha
          <input name="password" type="password" autoComplete="new-password" minLength={14} maxLength={128} required />
        </label>
        <button className="btn">Salvar nova senha</button>
      </ActionForm>
      <p><a href="/admin/recuperar-senha/">Solicitar outro link</a></p>
    </section>
  );
}
