import { currentAdmin } from "../../../src/modules/authentication/context";
import { redirect } from "next/navigation";
import { ActionForm } from "../components";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ senha?: string }>;
}) {
  if (await currentAdmin()) redirect("/admin/");
  const passwordUpdated = (await searchParams).senha === "atualizada";
  return (
    <section className="panel editorial">
      <h1>Acesso administrativo</h1>
      <p>Entre com o acesso criado para sua equipe.</p>
      {passwordUpdated && <p>Senha atualizada. Entre com a nova senha.</p>}
      <ActionForm action="/api/auth/login/">
        <label>
          E-mail
          <input
            name="email"
            type="email"
            autoComplete="username"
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
      </ActionForm>
      <p><a href="/admin/recuperar-senha/">Esqueci minha senha</a></p>
    </section>
  );
}
