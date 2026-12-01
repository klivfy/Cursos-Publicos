"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { getBatch } from "../../../../src/modules/editorial/batches";
import { batchActionLabels, batchItemLabels, batchStatusLabels, issueMessages } from "../../../../src/modules/editorial/batch-labels";
import { formatDateTime } from "../../../../src/modules/editorial/labels";
import { batchPost, batchRequest, errorMessage } from "../requests";

type Report = Awaited<ReturnType<typeof getBatch>>;
type DateField = "createdAt" | "expiresAt" | "confirmedAt" | "finishedAt";
export type ReportView = Omit<Report, DateField> & {
  createdAt: string;
  expiresAt: string;
  confirmedAt: string | null;
  finishedAt: string | null;
};
type Target = { label: string; filters: string[] };
const comparisonLabels: Record<string, string> = {
  ONLINE: "On-line", IN_PERSON: "Presencial", HYBRID: "Híbrido",
  NONE: "Sem seleção", FIRST_COME: "Ordem de inscrição", LOTTERY: "Sorteio",
  pt: "Português", es: "Espanhol", en: "Inglês",
};

function comparisonText(label: string, value: string | number | boolean | null) {
  if (value === null || value === "") return "A confirmar";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (typeof value === "string" && ["Modalidade", "Forma de ingresso", "Idioma"].includes(label) &&
      Object.hasOwn(comparisonLabels, value)) return comparisonLabels[value];
  return value;
}

export function BatchReport({
  initial, csrf, isOwner, initialExpired, target,
}: {
  initial: ReportView; csrf: string; isOwner: boolean; initialExpired: boolean; target: Target | null;
}) {
  const [report, setReport] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(initialExpired);
  const [error, setError] = useState("");
  const [pollingError, setPollingError] = useState(false);
  const mainHeading = useRef<HTMLHeadingElement>(null);
  const statusHeading = useRef<HTMLHeadingElement>(null);
  const itemsHeading = useRef<HTMLHeadingElement>(null);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const moveFocus = useRef<"status" | "items" | null>(null);
  const { id, page, status, counts, total } = report;
  const running = status === "QUEUED" || status === "RUNNING";
  const preview = status === "PREVIEW";
  const complete = !preview && !running;
  const canConfirm = preview && isOwner && !expired && counts.PENDING > 0;
  const pages = Math.ceil(total / report.pageSize);
  const url = "/api/admin/batches/" + encodeURIComponent(id) + "/";

  useEffect(() => { mainHeading.current?.focus(); }, []);
  useEffect(() => {
    if (error) errorNotice.current?.focus();
  }, [error]);

  useEffect(() => {
    if (moveFocus.current === "items") itemsHeading.current?.focus();
    if (moveFocus.current === "status") statusHeading.current?.focus();
    moveFocus.current = null;
  }, [report]);

  useEffect(() => {
    if (!preview || expired) return;
    const timeout = window.setTimeout(() => setExpired(true), Math.max(0, Date.parse(report.expiresAt) - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [report.expiresAt, expired, preview]);

  useEffect(() => {
    if (!running || busy || pollingError) return;
    const controller = new AbortController();
    let timer: number;
    const tick = async () => {
      try {
        const fresh = await batchRequest<ReportView>(url + "?page=" + page, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setReport(fresh);
        if (fresh.status === "RUNNING" || fresh.status === "QUEUED") timer = window.setTimeout(tick, 5000);
      } catch {
        if (!controller.signal.aborted) setPollingError(true);
      }
    };
    timer = window.setTimeout(tick, 5000);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [url, page, running, busy, pollingError]);

  async function update(nextPage = page, focus?: "status" | "items") {
    const fresh = await batchRequest<ReportView>(url + "?page=" + nextPage);
    moveFocus.current = focus ?? null;
    setPollingError(false);
    setReport(fresh);
  }

  async function changePage(nextPage: number) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await update(nextPage, "items");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function decide(event: FormEvent<HTMLFormElement>, operation: "confirm" | "cancel") {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const reason = String(data.get("reason") ?? "").trim();
    if (!reason) {
      setError("Informe a justificativa.");
      return;
    }
    if (operation === "confirm" && (!canConfirm || !data.has("confirm"))) return;
    setError("");
    setBusy(true);
    try {
      if (operation === "confirm")
        await batchPost("/api/admin/batches/", { csrf, batchId: id, confirmed: true, reason });
      else
        await batchPost(url + "cancel/", { csrf, reason });
      await update(page, "status");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function reverse() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const next = await batchPost<{ id: string }>("/api/admin/batches/preview/", { csrf, action: "REVERT", originalBatchId: id });
      window.location.assign("/admin/lotes/" + encodeURIComponent(next.id) + "/");
    } catch (error) {
      setError(errorMessage(error));
      setBusy(false);
    }
  }

  const stateLabel = preview && expired ? "Prévia expirada" : batchStatusLabels[status];

  return (
    <div className="batch-workspace">
      <p><Link href="/admin/lotes/">Voltar para operações em massa</Link></p>
      <h1 ref={mainHeading} tabIndex={-1}>{preview ? "Prévia do lote" : "Acompanhamento do lote"}</h1>
      <p>{batchActionLabels[report.action]} de {total} {total === 1 ? "curso" : "cursos"}</p>
      {target && <p>{target.label}{target.filters.length ? ". Filtros " + target.filters.join(", ") : ""}.</p>}
      {report.originalBatchId && <p><Link href={`/admin/lotes/${report.originalBatchId}/`}>Consultar o lote original</Link></p>}

      <section className="panel spaced" aria-labelledby="batch-status">
        <h2 ref={statusHeading} id="batch-status" tabIndex={-1}>Situação do lote</h2>
        <p role="status" aria-live="polite" aria-atomic="true">
          {stateLabel}.
          {running && ` ${total - counts.PENDING} de ${total} itens com resultado, ${counts.SUCCEEDED} concluídos.`}
          {complete && ` ${counts.SUCCEEDED} de ${total} ${total === 1 ? "item concluído" : "itens concluídos"}.`}
        </p>
        {running && <progress aria-label="Itens com resultado" max={total} value={total - counts.PENDING} />}
        <dl className="batch-totals">
          <div><dt>{preview ? "Aptos" : "Pendentes"}</dt><dd>{counts.PENDING}</dd></div>
          <div><dt>Bloqueados</dt><dd>{counts.BLOCKED}</dd></div>
          {preview && report.action !== "REVERT" && <>
            <div><dt>Com duplicata</dt><dd>{report.reasons.duplicates}</dd></div>
            <div><dt>Já publicados</dt><dd>{report.reasons.published}</dd></div>
          </>}
          {!preview && <>
            <div><dt>Concluídos</dt><dd>{counts.SUCCEEDED}</dd></div>
            <div><dt>Conflitos de versão</dt><dd>{counts.CONFLICT}</dd></div>
            <div><dt>Falhas</dt><dd>{counts.FAILED}</dd></div>
            <div><dt>Cancelados</dt><dd>{counts.CANCELLED}</dd></div>
          </>}
        </dl>
        {preview && <p>Prévia válida até <time dateTime={report.expiresAt}>{formatDateTime(new Date(report.expiresAt))}</time> (horário de Brasília).</p>}
        {report.reason && <p><strong>Justificativa</strong> {report.reason}</p>}
        {report.stopReason && <p><strong>Motivo do cancelamento</strong> {report.stopReason}</p>}
        {running && <p>Você pode fechar esta página e acompanhar o lote pelo histórico.</p>}
        {pollingError && <p role="alert">A atualização automática parou. Use Atualizar resultado para tentar novamente.</p>}
        <button type="button" className="outline" disabled={busy} onClick={() => void changePage(page)}>Atualizar resultado</button>
      </section>
      {error && <p ref={errorNotice} tabIndex={-1} className="notice batch-notice" role="alert">{error}</p>}

      {canConfirm && (
        <section className="panel spaced" aria-labelledby="batch-confirmation">
          <h2 id="batch-confirmation">Confirmar operação</h2>
          <p>A autorização vale para os {counts.PENDING} cursos aptos desta prévia. Os bloqueios serão mantidos no resultado.</p>
          <p>Se um curso apresentar conflito ou falha, o executor segue com os demais.</p>
          <form className="batch-stacked" onSubmit={(event) => void decide(event, "confirm")}>
            <label>Justificativa da decisão
              <textarea name="reason" required maxLength={500} rows={3} />
            </label>
            <label className="check">
              <input type="checkbox" name="confirm" required />
              Conferi a operação e a seleção do lote.
            </label>
            <button className="btn" disabled={busy}>Confirmar {batchActionLabels[report.action].toLowerCase()}</button>
          </form>
        </section>
      )}
      {preview && counts.PENDING === 0 && <p className="batch-notice">Revise os motivos por curso e gere uma nova prévia quando houver itens aptos.</p>}
      {preview && !isOwner && <p className="batch-notice">A pessoa que criou a prévia pode confirmar a operação.</p>}
      {preview && expired && <p className="batch-notice"><Link href="/admin/lotes/">Voltar para gerar nova prévia</Link></p>}

      {running && (
        <details className="panel spaced">
          <summary>Cancelar itens pendentes</summary>
          <p>Os itens já concluídos permanecem gravados.</p>
          <form className="batch-stacked" onSubmit={(event) => void decide(event, "cancel")}>
            <label>Motivo do cancelamento
              <textarea name="reason" required maxLength={500} rows={2} />
            </label>
            <button className="outline" disabled={busy}>Confirmar cancelamento</button>
          </form>
        </details>
      )}

      {complete && (
        <section className="panel spaced" aria-labelledby="batch-export">
          <h2 id="batch-export">Resultado do lote</h2>
          <div className="batch-actions">
            <a className="outline" href={url + "export/?format=csv"}>Baixar CSV</a>
            <a className="outline" href={url + "export/?format=json"}>Baixar JSON</a>
            {report.action !== "REVERT" && counts.SUCCEEDED > 0 &&
              <button type="button" className="outline" disabled={busy} onClick={() => void reverse()}>Gerar prévia de reversão</button>}
          </div>
        </section>
      )}

      <section className="batch-results" aria-labelledby="batch-items">
        <h2 ref={itemsHeading} id="batch-items" tabIndex={-1}>Cursos do lote</h2>
        <p>Página {page} de {pages}</p>
        <ul className="batch-list" role="list">
          {report.items.map((item) => {
            const issues = issueMessages(item.issues);
            return (
              <li key={item.courseId} className="panel">
                <h3><Link href={`/admin/cursos/${encodeURIComponent(item.courseId)}/`}>{item.title}</Link></h3>
                <p><strong>{preview && item.status === "PENDING" ? "Apto" : batchItemLabels[item.status]}</strong></p>
                <p>Versão na prévia {item.expectedVersion}{item.resultVersion !== null && ` · Versão resultante ${item.resultVersion}`}</p>
                {!preview && item.attempts > 0 && <p>Tentativas {item.attempts}</p>}
                {issues.length > 0 && <ul>{issues.map((message, index) => <li key={index}>{message}</li>)}</ul>}
                {item.comparison?.state === "STALE" && <p>O rascunho mudou depois da prévia. Gere outra para comparar a versão atual.</p>}
                {item.comparison?.state === "FIRST" && <p>Sem publicação anterior.</p>}
                {item.comparison?.state === "COMPARED" && (
                  item.comparison.differences.length ? (
                    <details>
                      <summary>Alterações desde a publicação</summary>
                      <dl>
                        {item.comparison.differences.map((difference) => (
                          <div key={difference.label}>
                            <dt>{difference.label}</dt>
                            <dd>Publicado {comparisonText(difference.label, difference.published)}</dd>
                            <dd>Rascunho {comparisonText(difference.label, difference.draft)}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  ) : <p>Os campos comparados coincidem com a última publicação.</p>
                )}
              </li>
            );
          })}
        </ul>
        {pages > 1 && (
          <nav className="pagination batch-actions" aria-label="Paginação dos cursos do lote">
            <button type="button" className="outline" disabled={busy || page <= 1} onClick={() => void changePage(page - 1)}>Página anterior</button>
            <span>Página {page} de {pages}</span>
            <button type="button" className="outline" disabled={busy || page >= pages} onClick={() => void changePage(page + 1)}>Próxima página</button>
          </nav>
        )}
      </section>
    </div>
  );
}
