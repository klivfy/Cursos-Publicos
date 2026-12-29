"use client";
import type { Role } from "@prisma/client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

const links = [
  ["/admin/", "Painel"],
  ["/admin/cursos/", "Cursos"],
  ["/admin/fontes/", "Fontes"],
  ["/admin/duplicatas/", "Duplicatas"],
  ["/admin/relatos/", "Relatos"],

  ["/admin/seguranca/", "Segurança"],
] as const;

const bare = (path: string) => path.replace(/\/$/, "") || "/";

export function AdminNav({ role, children }: { role: Role; children: ReactNode }) {
  const path = bare(usePathname());
  // No celular os links ficam recolhidos; o botão só responde depois da hidratação.
  const [open, setOpen] = useState(false), [ready, setReady] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => { setReady(true); }, []);
  // Esc fecha o menu com o foco no botão ou em um item dele.
  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || !open) return;
    setOpen(false);
    toggle.current?.focus();
  }
  const available = role === "OPERATOR" ? [...links] : [...links.slice(0, 2), ["/admin/lotes/", "Lotes"] as const, ...links.slice(2)];
  const visible = role === "ADMIN" ? [
    ...available, ["/admin/usuarios/", "Usuários"], ["/admin/privacidade/", "Privacidade"], ["/admin/auditoria/", "Auditoria"],
  ] : available;
  return (
    <>
      <button ref={toggle} type="button" className="outline admin-menu-toggle" aria-expanded={open}
        aria-controls="admin-menu" disabled={!ready} onClick={() => setOpen(!open)} onKeyDown={closeOnEscape}>
        Menu
      </button>
      <div id="admin-menu" className="admin-menu" data-open={open} onKeyDown={closeOnEscape}>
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
        {children}
      </div>
    </>
  );
}
