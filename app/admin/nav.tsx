"use client";
import { usePathname } from "next/navigation";

const links = [
  ["/admin/", "Painel"],
  ["/admin/cursos/", "Cursos"],
  ["/admin/fontes/", "Fontes"],
  ["/admin/duplicatas/", "Duplicatas"],
  ["/admin/relatos/", "Relatos"],
  ["/admin/usuarios/", "Usuários"],
] as const;

const bare = (path: string) => path.replace(/\/$/, "") || "/";

export function AdminNav() {
  const path = bare(usePathname());
  return (
    <nav className="controls" aria-label="Administração">
      {links.map(([href, text]) => {
        const target = bare(href);
        const current =
          target === "/admin"
            ? path === target
            : path === target || path.startsWith(target + "/");
        return (
          <a key={href} href={href} aria-current={current ? "page" : undefined}>
            {text}
          </a>
        );
      })}
    </nav>
  );
}
