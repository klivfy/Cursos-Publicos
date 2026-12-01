"use client";
import type { Role } from "@prisma/client";
import { usePathname } from "next/navigation";

const links = [
  ["/admin/", "Painel"],
  ["/admin/cursos/", "Cursos"],
  ["/admin/fontes/", "Fontes"],
  ["/admin/duplicatas/", "Duplicatas"],
  ["/admin/relatos/", "Relatos"],

  ["/admin/seguranca/", "Segurança"],
] as const;

const bare = (path: string) => path.replace(/\/$/, "") || "/";

export function AdminNav({ role }: { role: Role }) {
  const path = bare(usePathname());
  const available = role === "OPERATOR" ? [...links] : [...links.slice(0, 2), ["/admin/lotes/", "Lotes"] as const, ...links.slice(2)];
  const visible = role === "ADMIN" ? [
    ...available, ["/admin/usuarios/", "Usuários"], ["/admin/privacidade/", "Privacidade"], ["/admin/auditoria/", "Auditoria"],
  ] : available;
  return (
    <nav className="controls" aria-label="Administração">
      {visible.map(([href, text]) => {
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
