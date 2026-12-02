"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { PendingContactChange } from "../../../src/modules/public-account/contact";
import { AccountTime } from "../dates";
import { AccountFeedback, accountRequest, useAccountAction } from "../feedback";

export function ContactForm({ csrf, email, phone, localEmail, initialPending }: {
  csrf: string; email: boolean; phone: boolean; localEmail: boolean; initialPending: PendingContactChange | null;
}) {
  const [channel, setChannel] = useState<"email" | "phone">(email ? "email" : "phone");
  const [pending, setPending] = useState(initialPending);
  const action = useAccountAction();
  const confirmation = useRef<HTMLHeadingElement>(null);
  const focusConfirmation = useRef(false);
  const field = action.feedback?.error?.field;
  const fieldId = pending
    ? field === "code" && pending.verification !== "provider-email" ? "contact-code" : undefined
    : field === "password" && localEmail ? "contact-password" : field === "destination" ? "contact-destination" : undefined;

  useEffect(() => {
    if (pending && focusConfirmation.current) {
      focusConfirmation.current = false;
      confirmation.current?.focus();
    }
  }, [pending]);

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const destination = String(values.get("destination")).trim();
    const password = values.get("password");
    void action.run(async () => {
      const result = await accountRequest<Omit<PendingContactChange, "destination">>("/api/conta/contato/", csrf, {
        action: "start", channel, destination, ...(typeof password === "string" && { password }),
      });
      focusConfirmation.current = true;
      setPending({ ...result, destination });
    });
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("code");
    void action.run(async () => {
      await accountRequest("/api/conta/contato/", csrf, {
        action: "confirm", ...(typeof value === "string" && { code: value.trim().toLowerCase() }),
      });
      window.location.assign("/conta/login/?contato=atualizado");
    });
  }

  return <div className="account-stack">
    {pending ? <form className="account-stack" method="post" onSubmit={confirm}>
      <h3 ref={confirmation} tabIndex={-1}>Confirme a alteração</h3>
      <p>{pending.verification === "provider-email"
        ? <>Abra o link enviado para <strong>{pending.destination}</strong> neste navegador. Se o provedor pedir confirmação no endereço atual, confirme também nessa caixa de entrada.</>
        : <>Informe o código enviado para <strong>{pending.destination}</strong>.</>}</p>
      <p className="fine">Pedido válido até <AccountTime value={pending.expiresAt} /> (horário de Brasília). Depois da confirmação, entre novamente para continuar.</p>
      <fieldset disabled={action.disabled} className="account-fields">
        {pending.verification !== "provider-email" && <label className="account-control" htmlFor="contact-code">
          Código de confirmação
          <input id="contact-code" name="code" autoComplete="one-time-code" required
            inputMode={pending.verification === "sms" ? "numeric" : "text"}
            pattern={pending.verification === "sms" ? "[0-9]{6,10}" : "[a-fA-F0-9]{64}"}
            maxLength={pending.verification === "sms" ? 10 : 64}
            aria-invalid={fieldId === "contact-code" || undefined}
            aria-describedby={fieldId === "contact-code" ? "contact-feedback" : undefined} />
        </label>}
        <button className="btn" type="submit">{pending.verification === "provider-email" ? "Verificar confirmação do e-mail" : "Confirmar código"}</button>
      </fieldset>
      <a href="/conta/seguranca/">Recarregar estado da alteração</a>
    </form> : <form className="account-fields" method="post" onSubmit={start}>
      {!localEmail && <p>Entre novamente com o seu método de acesso se a sessão do provedor tiver expirado.</p>}
      <fieldset className="account-fields" disabled={action.disabled}>
        {email && phone && <label className="account-control">
          Canal para alterar
          <select value={channel} onChange={(event) => setChannel(event.target.value === "phone" ? "phone" : "email")}>
            <option value="email">E-mail</option><option value="phone">Telefone</option>
          </select>
        </label>}
        <label className="account-control" htmlFor="contact-destination">
          {channel === "email" ? "Novo e-mail" : "Novo telefone"}
          <input key={channel} id="contact-destination" name="destination" type={channel === "email" ? "email" : "tel"}
            autoComplete="off" required maxLength={channel === "email" ? 254 : 16}
            pattern={channel === "phone" ? "\\+[1-9][0-9]{7,14}" : undefined}
            aria-invalid={fieldId === "contact-destination" || undefined}
            aria-describedby={[channel === "phone" ? "contact-phone-help" : "", fieldId === "contact-destination" ? "contact-feedback" : ""].filter(Boolean).join(" ") || undefined} />
        </label>
        {channel === "phone" && <p id="contact-phone-help" className="fine">Inclua o código do país e o DDD. Exemplo +5511999999999.</p>}
        {localEmail && <label className="account-control" htmlFor="contact-password">
          Senha atual
          <input id="contact-password" name="password" type="password" autoComplete="current-password" maxLength={128} required
            aria-invalid={fieldId === "contact-password" || undefined}
            aria-describedby={fieldId === "contact-password" ? "contact-feedback" : undefined} />
        </label>}
        <button className="btn" type="submit">Enviar confirmação</button>
      </fieldset>
    </form>}
    <AccountFeedback result={action} id="contact-feedback" input={fieldId} />
  </div>;
}
