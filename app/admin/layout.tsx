import type { ReactNode } from "react";
import { currentAdmin } from "../../src/modules/authentication/context";
import { Logout } from "./components";
export const metadata = {
  title: "Administração | Curso Público",
  robots: { index: false, follow: false },
};
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const context = await currentAdmin();
  return (
    <div id="app">
      <a className="skip" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="admin-header">
        <div className="wrap top">
          <a className="brand" href="/">
            Curso Público
          </a>
          {context ? (
            <>
              <nav className="controls" aria-label="Administração">
                <a href="/admin/">Painel</a>
                <a href="/admin/cursos/">Cursos</a>
                <a href="/admin/fontes/">Fontes</a>
                <a href="/admin/duplicatas/">Duplicatas</a>
                <a href="/admin/relatos/">Relatos</a>
                <a href="/admin/usuarios/">Usuários</a>
              </nav>
              <Logout csrf={context.csrf} />
            </>
          ) : (
            <nav className="controls" aria-label="Administração">
              <a href="/admin/login/">Entrar</a>
            </nav>
          )}
        </div>
      </header>
      <main className="wrap page admin-main" id="conteudo" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
