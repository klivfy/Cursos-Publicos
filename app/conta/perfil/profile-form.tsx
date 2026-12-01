"use client";

import type { FormEvent } from "react";
import { AccountFeedback, accountRequest, fieldError, useAccountAction } from "../feedback";

const modalities = [
  ["ONLINE", "On-line"],
  ["IN_PERSON", "Presencial"],
  ["HYBRID", "Híbrida"],
] as const;
type Preferences = { areas: string[]; modalities: string[] };

export function ProfileForm({ csrf, name, preferences }: { csrf: string; name: string; preferences: Preferences }) {
  const action = useAccountAction();
  const areaError = action.feedback?.error?.field === "areas";

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void action.run(async () => {
      const areas = [...new Set(String(fields.get("areas")).split(/\r?\n/).map((area) => area.trim()).filter(Boolean))];
      if (areas.length > 12 || areas.some((area) => area.length > 100))
        fieldError("Informe até 12 áreas com no máximo 100 caracteres cada.", "areas");
      await accountRequest("/api/conta/perfil/", csrf, {
        name: String(fields.get("name")).trim(),
        alertPreferences: { areas, modalities: fields.getAll("modalities") },
      }, "PATCH");
      return "Perfil salvo.";
    });
  }

  return <form className="account-stack" method="post" onSubmit={save}>
    <fieldset className="account-fields" disabled={action.disabled}>
      <label className="account-control" htmlFor="profile-name">
        Nome <span className="fine">(opcional)</span>
        <input id="profile-name" name="name" autoComplete="name" maxLength={100} defaultValue={name} />
      </label>
      <section id="preferencias" className="panel account-stack" aria-labelledby="preferences-title">
        <h2 id="preferences-title">Preferências de alertas</h2>
        <p>Estas preferências ficam no perfil. Para receber alertas, confirme uma inscrição na página de alertas quando o serviço estiver disponível.</p>
        <label className="account-control" htmlFor="profile-areas">
          Áreas de interesse
          <textarea id="profile-areas" name="areas" rows={4} maxLength={1250}
            aria-describedby={areaError ? "profile-areas-help profile-feedback" : "profile-areas-help"}
            aria-invalid={areaError || undefined} defaultValue={preferences.areas.join("\n")} />
        </label>
        <p id="profile-areas-help" className="fine">Informe uma área por linha, até 12 áreas.</p>
        <fieldset className="account-fields">
          <legend>Modalidades de interesse</legend>
          <div className="account-actions">
            {modalities.map(([value, label]) => <label className="check" key={value}>
              <input type="checkbox" name="modalities" value={value} defaultChecked={preferences.modalities.includes(value)} />{label}
            </label>)}
          </div>
        </fieldset>
      </section>
      <button type="submit" className="btn">Salvar perfil</button>
    </fieldset>
    <AccountFeedback result={action} id="profile-feedback" input={areaError ? "profile-areas" : undefined} />
  </form>;
}
