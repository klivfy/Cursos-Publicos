import { AccountForm } from "../form";
export const dynamic = "force-dynamic";
export default function Login() {
  return (
    <main className="wrap page">
      <h1>Entrar</h1>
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
      <p>
        <a href="/conta/recuperar/">Esqueci minha senha</a>
      </p>
      <p>
        <a href="/conta/cadastro/">Criar conta</a>
      </p>
      <a href="/cursos/">Voltar ao catálogo</a>
    </main>
  );
}
