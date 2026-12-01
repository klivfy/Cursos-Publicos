"use client";

import { useState, type FormEvent } from "react";
import { AccountTime } from "../dates";
import { AccountFeedback, accountRequest, useAccountAction } from "../feedback";

type RequestEntry = { id: string; kind: "EXPORT" | "DELETE"; createdAt: string };
const filename = "curso-publico-conta.json";

function download(data: object) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PrivacyControls({ csrf, initialRequests }: { csrf: string; initialRequests: RequestEntry[] }) {
  const [requests, setRequests] = useState(initialRequests);
  const exportAction = useAccountAction();
  const deleteAction = useAccountAction();
  const deletion = requests.find(({ kind }) => kind === "DELETE");

  function add(entries: RequestEntry[]) {
    setRequests((current) => {
      const combined = new Map(current.map((entry) => [entry.id, entry]));
      for (const entry of entries) combined.set(entry.id, entry);
      return [...combined.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    });
  }

  function exportAccount() {
    void exportAction.run(async () => {
      const data = await accountRequest<{ requests: RequestEntry[] }>("/api/conta/privacidade/exportar/", csrf, {});
      download(data);
      add(data.requests);
      return "O arquivo JSON está pronto. Confira os downloads do seu navegador.";
    });
  }

  function requestDeletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void deleteAction.run(async () => {
      const { request } = await accountRequest<{ request: RequestEntry }>("/api/conta/privacidade/", csrf, { kind: "DELETE" });
      add([request]);
      return "Pedido de exclusão registrado. A equipe responsável vai analisar a solicitação.";
    });
  }

  return <div className="account-stack">
    <section className="panel account-stack" aria-labelledby="data-download">
      <h2 id="data-download">Exportar meus dados</h2>
      <p>Baixe em JSON os dados do seu perfil, favoritos, datas das sessões ativas e solicitações.</p>
      <button className="btn" type="button" disabled={exportAction.disabled} onClick={exportAccount}>Baixar meus dados em JSON</button>
      <AccountFeedback result={exportAction} />
    </section>
    <section className="panel account-stack" aria-labelledby="request-deletion">
      <h2 id="request-deletion">Solicitar exclusão da conta</h2>
      <p>A equipe analisa o pedido antes de qualquer exclusão, conforme a política de privacidade.</p>
      {deletion ? <p className="notice">Pedido já registrado em <AccountTime value={deletion.createdAt} />. Consulte a referência no histórico abaixo.</p>
        : <details>
          <summary>Preparar pedido de exclusão</summary>
          <form method="post" className="account-stack" onSubmit={requestDeletion}>
            <fieldset className="account-fields" disabled={deleteAction.disabled}>
              <label className="check">
                <input type="checkbox" required /> Confirmo que quero solicitar a exclusão da minha conta.
              </label>
              <button className="outline" type="submit">Registrar pedido de exclusão</button>
            </fieldset>
          </form>
        </details>}
      <AccountFeedback result={deleteAction} />
    </section>
    <section className="panel account-stack" aria-labelledby="request-history">
      <h2 id="request-history">Histórico de solicitações</h2>
      {requests.length ? <>
        <p className="fine">Datas no horário de Brasília.</p>
        <ul className="account-sessions" role="list">
          {requests.map((entry) => <li key={entry.id}>
            <h3>{entry.kind === "EXPORT" ? "Exportação de dados" : "Pedido de exclusão"}</h3>
            <p><AccountTime value={entry.createdAt} /></p>
            <p className="fine">Referência <span>{entry.id}</span></p>
          </li>)}
        </ul>
      </> : <p>Você ainda não tem solicitações registradas.</p>}
      <a href="/privacidade/">Consultar política de privacidade</a>
    </section>
  </div>;
}
