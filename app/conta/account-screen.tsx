import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppError, csrf } from "../../src/lib/security";
import { publicAccountContext } from "../../src/modules/public-account/http";
import { AccountForm } from "./form";

const navigation = {
  summary: { href: "/conta/", title: "Minha conta" },
  profile: { href: "/conta/perfil/", title: "Perfil" },
  security: { href: "/conta/seguranca/", title: "Segurança" },
  privacy: { href: "/conta/privacidade/", title: "Privacidade" },
};

export type AccountSection = keyof typeof navigation;

export async function loadAccount<T>(read: (context: Awaited<ReturnType<typeof publicAccountContext>>) => Promise<T>) {
  try {
    const context = await publicAccountContext();
    return { data: await read(context), csrf: csrf(context.value) };
  } catch (error) {
    if (error instanceof AppError && error.status === 401) redirect("/conta/login/");
    return null;
  }
}

export function AccountScreen({ section, token, children }: {
  section: AccountSection;
  token?: string;
  children?: ReactNode;
}) {
  const page = navigation[section];
  return <>
    <a className="skip" href="#conta-conteudo">Pular para o conteúdo</a>
    <header className="account-header">
      <div className="wrap account-header-inner">
        <Link className="brand" href="/">Curso Público</Link>
        <nav className="account-nav" aria-label="Área da conta">
          {Object.entries(navigation).map(([id, link]) =>
            <Link key={id} href={link.href} aria-current={id === section ? "page" : undefined}>{link.title}</Link>
          )}
        </nav>
        {token && <div className="account-signout">
          <AccountForm action="/api/conta/logout/" redirect="/conta/login/">
            <input type="hidden" name="csrf" value={token} />
            <button className="outline" type="submit">Sair</button>
          </AccountForm>
        </div>}
      </div>
    </header>
    <main id="conta-conteudo" className="wrap page account-screen" tabIndex={-1}>
      <h1>{page.title}</h1>
      {children ?? <section className="panel" aria-labelledby="account-unavailable">
        <h2 id="account-unavailable">Área temporariamente indisponível</h2>
        <p>Não foi possível carregar os dados da conta.</p>
        <a className="outline" href={page.href}>Tentar novamente</a>
      </section>}
    </main>
  </>;
}
