import { requireAdmin } from "../../../src/modules/authentication/context";
import { listUsers } from "../../../src/modules/authentication/users";
import { ActionForm } from "../components";
export default async function Users() {
  const { user, csrf } = await requireAdmin();
  if (user.role !== "ADMIN")
    return (
      <>
        <h1>Usuários administrativos</h1>
        <p>Somente administradores podem gerenciar acessos.</p>
      </>
    );
  const users = await listUsers();
  return (
    <>
      <h1>Usuários administrativos</h1>
      <p>
        Cadastre acessos para a equipe e gerencie os papéis e o estado das contas.
      </p>
      <p><a className="btn" href="/admin/usuarios/novo/">Cadastrar usuário</a></p>
      {users.map((u) => (
        <section key={u.id} className="panel spaced">
          <h2>{u.name}</h2>
          <p>{u.email}</p>
          {u.id === user.id ? (
            <p>Seu próprio acesso não pode ser alterado nesta sessão.</p>
          ) : (
            <ActionForm action="/api/admin/user/">
              <input type="hidden" name="csrf" value={csrf} />
              <input type="hidden" name="id" value={u.id} />
              <label>
                Papel
                <select name="role" defaultValue={u.role}>
                  {["OPERATOR", "EDITOR", "ADMIN"].map((role) => (
                    <option key={role}>{role}</option>
                  ))}
                </select>
              </label>
              <label>
                Acesso
                <select name="active" defaultValue={String(u.active)}>
                  <option value="true">Ativo</option>
                  <option value="false">Desativado</option>
                </select>
              </label>
              <button className="btn">Atualizar acesso</button>
            </ActionForm>
          )}
        </section>
      ))}
    </>
  );
}
