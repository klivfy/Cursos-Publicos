"use client";

import { useRef, useState, type FormEvent } from "react";
import { createClient } from "../../src/lib/supabase/browser";

type Method = "email" | "phone";

export function SupabaseLogin() {
  const [method, setMethod] = useState<Method>("email");
  const [destination, setDestination] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const status = useRef<HTMLParagraphElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const supabase = createClient();
      if (!sent) {
        const result =
          method === "email"
            ? await supabase.auth.signInWithOtp({
                email: destination.trim().toLowerCase(),
                options: {
                  emailRedirectTo: `${window.location.origin}/auth/callback`,
                },
              })
            : await supabase.auth.signInWithOtp({
                phone: destination.trim(),
                options: { shouldCreateUser: true },
              });
        if (result.error) throw result.error;
        setSent(true);
        setMessage(
          method === "email"
            ? "Enviamos um link de acesso. Abra a mensagem neste dispositivo para entrar."
            : "Enviamos um código por SMS. Digite-o para concluir a entrada.",
        );
      } else if (method === "phone") {
        const verified = await supabase.auth.verifyOtp({
          phone: destination.trim(),
          token: code.trim(),
          type: "sms",
        });
        if (verified.error) throw verified.error;
        const response = await fetch("/api/conta/supabase/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Não foi possível entrar.");
        window.location.assign("/conta/");
        return;
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : "";
      setMessage(
        detail.includes("fetch")
          ? "Não foi possível conectar ao serviço de autenticação. Tente novamente."
          : detail || "Não foi possível enviar ou validar o código. Tente novamente.",
      );
    } finally {
      setBusy(false);
      status.current?.focus();
    }
  }

  function changeMethod(next: Method) {
    setMethod(next);
    setDestination("");
    setCode("");
    setSent(false);
    setMessage("");
  }

  return (
    <section aria-labelledby="access-code-title">
      <h2 id="access-code-title">Entrar sem senha</h2>
      <p>Receba um link no e-mail ou um código por SMS.</p>
      <div className="formgrid">
        <fieldset className="full" disabled={busy}>
          <legend>Escolha como quer entrar</legend>
          <label>
            <input
              type="radio"
              name="login-method"
              checked={method === "email"}
              onChange={() => changeMethod("email")}
            />
            E-mail
          </label>
          <label>
            <input
              type="radio"
              name="login-method"
              checked={method === "phone"}
              onChange={() => changeMethod("phone")}
            />
            Telefone
          </label>
        </fieldset>
        <form className="formgrid full" onSubmit={submit}>
          <label>
            {method === "email" ? "E-mail" : "Telefone com código do país"}
            <input
              name={method === "email" ? "email" : "phone"}
              type={method === "email" ? "email" : "tel"}
              autoComplete={method === "email" ? "email" : "tel"}
              inputMode={method === "phone" ? "tel" : undefined}
              placeholder={method === "phone" ? "+5511999999999" : undefined}
              pattern={method === "phone" ? "\\+[1-9][0-9]{7,14}" : undefined}
              title={method === "phone" ? "Informe o telefone no formato internacional, por exemplo +5511999999999." : undefined}
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
              required
              disabled={sent || busy}
              maxLength={method === "email" ? 254 : 16}
            />
          </label>
          {sent && method === "phone" && (
            <label>
              Código recebido por SMS
              <input
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6,8}"
                minLength={6}
                maxLength={8}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                required
              />
            </label>
          )}
          <button className="btn" type="submit" disabled={busy}>
            {busy
              ? "Aguarde…"
              : sent && method === "phone"
                ? "Confirmar código"
                : sent
                  ? "Link enviado"
                  : method === "email"
                    ? "Enviar link de acesso"
                    : "Enviar código por SMS"}
          </button>
        </form>
      </div>
      <p ref={status} tabIndex={-1} role="status" aria-live="polite">
        {message}
      </p>
    </section>
  );
}
