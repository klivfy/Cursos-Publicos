import { requireAdmin } from "../../../../src/modules/authentication/context";
import { ActionForm } from "../../components";

export default async function NewUser() {
  const { user, csrf } = await requireAdmin();
  if (user.role !== "ADMIN")
    return (
      <>
        <h1>Cadastrar usuário administrativo</h1>
        <p>Somente administradores podem criar acessos à equipe.</p>
      </>
    );
  return (
    <>
      <h1>Cadastrar usuário administrativo</h1>
      <p>
        O acesso será criado imediatamente. Compartilhe a senha inicial por um
        canal seguro e oriente a pessoa a alterá-la após o primeiro acesso.
      </p>
      <section className="panel">
        <ActionForm action="/api/admin/user/create/" refresh={false}>
          <input type="hidden" name="csrf" value={csrf} />
          <label>
            Nome
            <input name="name" autoComplete="name" required minLength={2} maxLength={120} />
          </label>
          <label>
            E-mail
            <input name="email" type="email" autoComplete="email" required maxLength={254} />
          </label>
          <label>
            Senha inicial
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={14}
              maxLength={128}
              aria-describedby="password-help"
            />
          </label>
          <p id="password-help" className="full">
            Use pelo menos 14 caracteres. A senha não será exibida novamente.
          </p>
          <label>
            Papel
            <select name="role" defaultValue="OPERATOR">
              <option value="OPERATOR">Operação</option>
              <option value="EDITOR">Edição</option>
              <option value="ADMIN">Administração</option>
            </select>
          </label>
          <button className="btn">Criar acesso</button>
          <a className="outline" href="/admin/usuarios/">Voltar aos usuários</a>
        </ActionForm>
      </section>
    </>
  );
}
