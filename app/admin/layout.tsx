import type { ReactNode } from "react";
export const metadata = {
  title: "Administração | Curso Público",
  robots: { index: false, follow: false },
};
export default function AdminLayout({ children }: { children: ReactNode }) {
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
          <nav className="controls" aria-label="Administração">
            <a href="/admin/">Painel</a>
            <a href="/admin/cursos/">Cursos</a>
            <a href="/admin/fontes/">Fontes</a>
            <a href="/admin/duplicatas/">Duplicatas</a>
            <a href="/admin/relatos/">Relatos</a>
            <a href="/admin/usuarios/">Usuários</a>
          </nav>
        </div>
      </header>
      <main className="wrap page admin-main" id="conteudo" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
