"use client";

import { useState } from "react";
import { AccountTime, formatAccountTime } from "../dates";
import { AccountFeedback, accountRequest, useAccountAction } from "../feedback";

type Session = { id: string; createdAt: string; expiresAt: string; current: boolean };
type Revoke = { sessionId: string } | { scope: "others" | "all" };

export function Sessions({ csrf, initialSessions }: { csrf: string; initialSessions: Session[] }) {
  const [sessions, setSessions] = useState(initialSessions);
  const action = useAccountAction();

  function revoke(command: Revoke) {
    void action.run(async () => {
      const result = await accountRequest<{ currentRevoked: boolean }>("/api/conta/sessoes/", csrf, command);
      if (result.currentRevoked) {
        window.location.assign("/conta/login/?sessao=encerrada");
        return;
      }
      setSessions((items) => items.filter((item) => "sessionId" in command ? item.id !== command.sessionId : item.current));
      return "Sessões selecionadas encerradas.";
    });
  }

  return <section className="panel account-stack" aria-labelledby="account-sessions">
    <h2 id="account-sessions">Sessões ativas</h2>
    {sessions.length ? <>
      <p className="fine">Datas no horário de Brasília. Use “Sair” para encerrar apenas esta sessão.</p>
      <ul className="account-sessions" role="list">
        {sessions.map((item) => <li key={item.id}>
          <h3>{item.current ? "Sessão atual" : "Outra sessão"}</h3>
          <p>Início em <AccountTime value={item.createdAt} />. Expira em <AccountTime value={item.expiresAt} />.</p>
          {!item.current && <button className="outline" type="button" aria-label={"Encerrar sessão iniciada em " + formatAccountTime(item.createdAt)}
            disabled={action.disabled} onClick={() => revoke({ sessionId: item.id })}>Encerrar sessão</button>}
        </li>)}
      </ul>
      <div className="account-actions">
        {sessions.some(({ current }) => !current) && <button className="outline" type="button" disabled={action.disabled}
          onClick={() => revoke({ scope: "others" })}>Encerrar outras sessões</button>}
        <details>
          <summary>Encerrar todas as sessões</summary>
          <p>Você sairá da conta neste navegador e nos outros dispositivos.</p>
          <button className="outline" type="button" disabled={action.disabled}
            onClick={() => revoke({ scope: "all" })}>Confirmar e sair</button>
        </details>
      </div>
    </> : <p>Nenhuma sessão ativa foi encontrada.</p>}
    <AccountFeedback result={action} />
  </section>;
}
