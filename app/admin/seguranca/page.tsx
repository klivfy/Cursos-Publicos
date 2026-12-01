import { requireAdmin } from "../../../src/modules/authentication/context";
import { ActionForm } from "../components";

export default async function AdminSecurity() {
  const { csrf } = await requireAdmin();
  return (
    <section className="panel editorial">
      <h1>Alterar senha administrativa</h1>
      <p>Use pelo menos 14 caracteres. Ao salvar, as sessões administrativas serão encerradas em todos os dispositivos.</p>
      <ActionForm action="/api/auth/senha/alterar/" redirect="/admin/login/?senha=atualizada">
        <input type="hidden" name="csrf" value={csrf} />
        <label>
          Senha atual
          <input name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required />
        </label>
        <label>
          Nova senha
          <input name="password" type="password" autoComplete="new-password" minLength={14} maxLength={128} required />
        </label>
        <button className="btn">Salvar nova senha</button>
      </ActionForm>
    </section>
  );
}
