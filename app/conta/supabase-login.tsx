"use client";

import { useRef, useState, type FormEvent } from "react";
import { createClient } from "../../src/lib/supabase/browser";
import { isAuthError } from "@supabase/supabase-js";

type Method = "email" | "phone";

export function SupabaseLogin({ email, phone, signup }: {
  email: boolean;
  phone: boolean;
  signup: boolean;
}) {
  const [method, setMethod] = useState<Method>(email ? "email" : "phone");
  const [destination, setDestination] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const status = useRef<HTMLParagraphElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (sent && method === "email")) return;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const supabase = createClient();
      if (!sent) {
        const result =
          method === "email"
            ? await supabase.auth.signInWithOtp({
                email: destination.trim().toLowerCase(),
                options: {
                  emailRedirectTo: `${window.location.origin}/auth/callback`,
                  shouldCreateUser: signup,
                },
              })
            : await supabase.auth.signInWithOtp({
                phone: destination.trim(),
                options: { shouldCreateUser: signup },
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
        if (!response.ok) {
          setFailed(true);
          setMessage(result.error || "Não foi possível entrar. Tente novamente.");
          return;
        }
        window.location.assign("/conta/");
        return;
      }
    } catch (error) {
      setFailed(true);
      setMessage(
        isAuthError(error) && error.status === 429
          ? "Muitas tentativas. Aguarde alguns minutos e tente novamente."
          : sent
            ? "Não foi possível validar o código. Confira o SMS ou solicite outro código."
            : "Não foi possível enviar a mensagem de acesso. Tente novamente em alguns minutos.",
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
      <p>{email && phone ? "Receba um link no e-mail ou um código por SMS." :
        email ? "Receba um link de acesso no e-mail." : "Receba um código de acesso por SMS."}</p>
      <div className="formgrid">
        {email && phone && <fieldset className="full" disabled={busy}>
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
        </fieldset>}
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
          <button className="btn" type="submit" disabled={busy || (sent && method === "email")}>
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
          {sent && (
            <button className="outline" type="button" disabled={busy} onClick={() => {
              setSent(false);
              setCode("");
              setMessage("");
            }}>
              {method === "email" ? "Solicitar outro link" : "Solicitar outro código"}
            </button>
          )}
        </form>
      </div>
      <p ref={status} tabIndex={-1} role="status" aria-live="polite"
        className={!message ? undefined : failed ? "formmsg error" : "formmsg"}>
        {message}
      </p>
    </section>
  );
}
