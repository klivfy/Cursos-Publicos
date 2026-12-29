"use client";
import { useRef, useState, type FormEvent, type ReactNode } from "react";

export function AccountForm({
  action,
  children,
  redirect,
  fragment = false,
}: {
  action: string;
  children: ReactNode;
  redirect?: string;
  fragment?: boolean;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const status = useRef<HTMLParagraphElement>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(
      new FormData(event.currentTarget).entries(),
    );
    if (fragment)
      data.token =
        new URLSearchParams(location.hash.slice(1)).get("token") || "";
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch(action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      setMessage(result.message || result.error || "Confira os campos.");
      setFailed(!response.ok);
      if (response.ok && redirect) {
        location.assign(redirect);
        return;
      }
      if (response.ok && fragment)
        history.replaceState(null, "", location.pathname);
    } catch {
      setMessage("Não foi possível conectar. Tente novamente.");
      setFailed(true);
    } finally {
      setBusy(false);
      status.current?.focus();
    }
  }
  return (
    <form method="post" action={action} className="formgrid" onSubmit={submit}>
      <fieldset className="full admin-fields" disabled={busy}>
        {children}
      </fieldset>
      <p ref={status} tabIndex={-1} role="status" aria-live="polite"
        className={busy ? undefined : failed ? "formmsg error full" : message ? "formmsg full" : undefined}>
        {busy ? "Aguarde…" : message}
      </p>
    </form>
  );
}
