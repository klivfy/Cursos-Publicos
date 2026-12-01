"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { readStoredFavorites } from "../../public/js/ui";
import { SiteIcon } from "./icons";

export function NavigationActions({ accountCookie, current, menu }: {
  accountCookie: boolean;
  current: boolean;
  menu: ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setReady(true);
    const controller = new AbortController();
    if (!accountCookie) {
      setCount(readStoredFavorites().length);
    } else {
      fetch("/api/conta/favoritos/", { signal: controller.signal }).then(async (response) => {
        if (controller.signal.aborted) return;
        if (response.status === 401) setCount(readStoredFavorites().length);
        if (!response.ok) return;
        const { slugs } = await response.json();
        if (!controller.signal.aborted && Array.isArray(slugs)) setCount(slugs.length);
      }).catch(() => { /* A página e o atalho permanecem utilizáveis. */ });
    }

    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      if (accountCookie) window.location.reload();
      else setCount(readStoredFavorites().length);
    }
    window.addEventListener("pageshow", restore);
    return () => {
      controller.abort();
      window.removeEventListener("pageshow", restore);
    };
  }, [accountCookie]);

  return (
    <>
      <div className="topactions">
        <a className="favlink" aria-label={`Favoritos ${count}`} href="/favoritos/">
          <SiteIcon name="heart" /><span>Favoritos</span>{" "}<span className="count">{count}</span>
        </a>
        <a className="btn maincta" href="/cursos/" aria-current={current ? "page" : undefined}>Encontrar cursos</a>
        <button ref={trigger} type="button" className="menub" aria-label="Abrir menu" aria-haspopup="dialog"
          aria-controls="menu" aria-expanded={open} disabled={!ready} onClick={() => {
            dialog.current?.showModal();
            setOpen(true);
          }}>
          <SiteIcon name="menu" />
        </button>
      </div>
      <dialog id="menu" ref={dialog} aria-label="Menu principal" onClose={() => {
        setOpen(false);
        trigger.current?.focus();
      }}>
        <button type="button" className="close" aria-label="Fechar menu" onClick={() => dialog.current?.close()}>
          <SiteIcon name="close" />
        </button>
        <h2>Menu</h2>
        {menu}
      </dialog>
    </>
  );
}
