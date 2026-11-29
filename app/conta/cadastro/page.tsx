import { AccountForm } from "../form";
export const dynamic = "force-dynamic";
export default function Cadastro() {
  return (
    <main className="wrap page">
      <h1>Criar conta</h1>
      <p>
        Em ambiente de teste, use um endereço terminado em @example.test. O link
        de confirmação ficará na caixa local.
      </p>
      <AccountForm action="/api/conta/cadastro/">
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
        <button className="btn">Enviar confirmação</button>
      </AccountForm>
      <p>
        <a href="/conta/login/">Já tenho conta</a>
      </p>
      <a href="/cursos/">Voltar ao catálogo</a>
    </main>
  );
}
