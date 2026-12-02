"use client";

import { useEffect, useRef, useState } from "react";

class AccountActionError extends Error {
  constructor(message: string, public status?: number, public field?: string) {
    super(message);
  }
}

export function fieldError(message: string, field: string): never {
  throw new AccountActionError(message, undefined, field);
}

export async function accountRequest<T>(path: string, csrf: string, input: object, method: "POST" | "PATCH" = "POST"): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, csrf }),
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw new AccountActionError(data.error ?? "Não foi possível concluir. Tente novamente.", response.status, data.field);
  return data;
}

export function useAccountAction() {
  const pending = useRef(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error?: AccountActionError }>();
  useEffect(() => { setReady(true); }, []);

  async function run(action: () => Promise<string | void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback(undefined);
    try {
      const message = await action();
      if (message) setFeedback({ message });
    } catch (error) {
      const issue = error instanceof AccountActionError
        ? error
        : new AccountActionError("Não foi possível concluir. Tente novamente.");
      setFeedback({ error: issue, message: issue.message });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return { disabled: !ready || busy, busy, feedback, run };
}

export function AccountFeedback({ result, id, input }: {
  result: ReturnType<typeof useAccountAction>;
  id?: string;
  input?: string;
}) {
  const status = useRef<HTMLParagraphElement>(null);
  const { feedback } = result;
  useEffect(() => {
    if (!feedback) return;
    const field = input && document.getElementById(input);
    if (field) field.focus();
    else status.current?.focus();
  }, [feedback, input]);
  return <>
    <p id={id} ref={status} tabIndex={-1} role="status"
      className={feedback?.error ? "formmsg error" : "formmsg"}>
      {result.busy ? "Aguarde…" : feedback?.message}
    </p>
    {feedback?.error?.status === 401 && !feedback.error.field && <p><a href="/conta/login/">Entrar novamente</a></p>}
  </>;
}
