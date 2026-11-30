"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function AlertForm({ csrf }: { csrf: string }) {
  const [email, setEmail] = useState("");
  const [id, setId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = id
      ? { action: "erase", id, confirmed: new FormData(form).get("confirmed") }
      : { action: "lookup", email };
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrf, ...input }),
      });
      const result = await response.json();
      if (response.ok) {
        setId(result.id || "");
        if (id) {
          setEmail("");
          router.refresh();
        }
      }
      setMessage(result.message || result.error || "Tente novamente.");
    } catch {
      setMessage("Falha na conexão. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form method="post" action="/api/admin/alert/privacy/" onSubmit={submit}>
      <fieldset disabled={busy} className="admin-fields">
        <legend>Exclusão individual de alerta</legend>
        <label>
          E-mail do pedido
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
            required
            maxLength={254}
            readOnly={Boolean(id)}
          />
        </label>
        {id && (
          <>
            <label className="check">
              <input type="checkbox" name="confirmed" value="true" required />
              Verifiquei a titularidade e confirmo a exclusão definitiva deste
              alerta do banco ativo.
            </label>
            <button
              type="button"
              className="outline"
              onClick={() => {
                setId("");
                setMessage("");
              }}
            >
              Alterar endereço
            </button>
          </>
        )}
        <button className="btn" type="submit">
          {id ? "Excluir alerta" : "Localizar alerta"}
        </button>
      </fieldset>
      <p role="status">{busy ? "Processando…" : message}</p>
    </form>
  );
}
