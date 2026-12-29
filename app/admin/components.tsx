"use client";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
export function ActionForm({
  action,
  children,
  refresh = true,
  courseCreated = false,
  readLinkToken = false,
  redirect,
  nextHref,
  waitForHydration = false,
}: {
  action: string;
  children: ReactNode;
  refresh?: boolean;
  courseCreated?: boolean;
  readLinkToken?: boolean;
  redirect?: string;
  /** Destino do botão marcado com data-next, depois de registrar. */
  nextHref?: string;
  waitForHydration?: boolean;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [ready, setReady] = useState(!waitForHydration);
  useEffect(() => { setReady(true); }, []);
  const status = useRef<HTMLParagraphElement>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const openNext = (event.nativeEvent as SubmitEvent).submitter?.hasAttribute("data-next");
    setBusy(true);
    setMessage("");
    const data = Object.fromEntries(new FormData(form).entries());
    if (readLinkToken && !data.token)
      data.token =
        new URLSearchParams(location.hash.slice(1)).get("token") || "";
    try {
      const response = await fetch(action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(result.error || "Confira os campos.");
        return;
      }
      setMessage(result.message || "Alteração registrada.");
      if (readLinkToken) history.replaceState(null, "", location.pathname);
      if (openNext && nextHref) location.assign(nextHref);
      else if (redirect) location.assign(redirect);
      else if (action === "/api/auth/login/") location.assign("/admin/");
      else if (action === "/api/auth/logout/") location.assign("/admin/login/");
      else if (courseCreated && typeof result.id === "string")
        location.assign("/admin/cursos/" + encodeURIComponent(result.id) + "/");
      else if (refresh) location.reload();
    } catch {
      setMessage("Não foi possível conectar. Tente novamente.");
    } finally {
      setBusy(false);
      status.current?.focus();
    }
  }
  return (
    <form className="formgrid" method="post" action={action} onSubmit={submit}>
      <fieldset disabled={!ready || busy} className="full admin-fields">
        {children}
      </fieldset>
      <p ref={status} tabIndex={-1} role="status" aria-live="polite" className="full">
        {busy ? "Registrando…" : message}
      </p>
    </form>
  );
}
export function Logout({ csrf }: { csrf: string }) {
  return (
    <ActionForm action="/api/auth/logout/">
      <input type="hidden" name="csrf" value={csrf} />
      <button className="outline">Sair</button>
    </ActionForm>
  );
}
