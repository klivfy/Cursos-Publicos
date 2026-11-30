import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { csrf } from "../../src/lib/security";
import {
  publicCookie,
  session,
} from "../../src/modules/public-account/service";
import { AccountForm } from "./form";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function Conta() {
  const value = (await cookies()).get(publicCookie)?.value;
  const account = await session(value);
  if (!account || !value) redirect("/conta/login/");
  return (
    <main className="wrap page">
      <h1>Minha conta</h1>
      <p>{account.name || account.email || account.phone}</p>
      <AccountForm action="/api/conta/logout/" redirect="/conta/login/">
        <input type="hidden" name="csrf" value={csrf(value)} />
        <button className="outline">Sair</button>
      </AccountForm>
      <p><a href="/favoritos/">Ver meus favoritos</a></p>
      <a href="/cursos/">Voltar ao catálogo</a>
    </main>
  );
}
