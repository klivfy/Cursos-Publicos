"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { batchFilterOptions, BatchScope, BatchSelection, listBatchCourses } from "../../../src/modules/editorial/batches";
import { batchScopeLabels, courseStatusLabels } from "../../../src/modules/editorial/batch-labels";
import { batchPost, batchRequest, errorMessage } from "./requests";

type Options = Awaited<ReturnType<typeof batchFilterOptions>>;
type Results = Awaited<ReturnType<typeof listBatchCourses>>;
type Filters = Omit<BatchSelection, "courseIds">;
const manualLimit = 250;

export function BatchSelectionForm({ options, csrf }: { options: Options; csrf: string }) {
  const [kind, setKind] = useState<BatchScope["kind"]>("CATALOG_INSTITUTION");
  const [value, setValue] = useState("");
  const [active, setActive] = useState<Filters | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const selectPage = useRef<HTMLInputElement>(null);
  const focusResults = useRef(false);
  const scopeValues = kind === "PLATFORM"
    ? options.platforms.map((name) => ({ id: name, name }))
    : options.institutions;
  const pageIds = results?.courses.map(({ id }) => id) ?? [];
  const markedOnPage = pageIds.filter((id) => selected.has(id)).length;
  const pageSelected = pageIds.length > 0 && markedOnPage === pageIds.length;
  const visibleSelection = all ? results?.total ?? 0 : selected.size;
  const maxPages = results ? Math.ceil(results.total / results.pageSize) : 0;

  useEffect(() => {
    if (focusResults.current && results) {
      heading.current?.focus();
      focusResults.current = false;
    }
  }, [results]);
  useEffect(() => {
    if (selectPage.current)
      selectPage.current.indeterminate = markedOnPage > 0 && !pageSelected;
  }, [markedOnPage, pageSelected, all]);
  useEffect(() => {
    if (error) errorNotice.current?.focus();
  }, [error]);

  async function search(filters: Filters, page: number, newSearch: boolean) {
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams({
        kind: filters.scope.kind, value: filters.scope.value, page: String(page),
        ...(filters.q && { q: filters.q }),
        ...(filters.sourceId && { sourceId: filters.sourceId }),
        ...(filters.status && { status: filters.status }),
      });
      const found = await batchRequest<Results>("/api/admin/batches/courses/?" + query);
      if (newSearch) {
        setActive(filters);
        setSelected(new Set());
        setAll(false);
      }
      focusResults.current = true;
      setResults(found);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !value) return;
    const fields = new FormData(event.currentTarget);
    const status = String(fields.get("status") ?? "");
    void search({
      scope: { kind, value },
      q: String(fields.get("q") ?? "").trim() || undefined,
      sourceId: String(fields.get("sourceId") ?? "") || undefined,
      status: status ? status as keyof typeof courseStatusLabels : undefined,
    }, 1, true);
  }

  function toggle(ids: string[], on: boolean) {
    const next = new Set(selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    if (next.size > manualLimit) {
      setError("Selecione até 250 cursos manualmente ou aplique um filtro mais específico.");
      return;
    }
    setError("");
    setSelected(next);
  }

  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || busy || !visibleSelection) return;
    const action = new FormData(event.currentTarget).get("action");
    setBusy(true);
    setError("");
    try {
      const report = await batchPost<{ id: string }>("/api/admin/batches/preview/", {
        csrf, action,
        selection: { ...active, ...(all ? {} : { courseIds: [...selected] }) },
      });
      window.location.assign("/admin/lotes/" + encodeURIComponent(report.id) + "/");
    } catch (error) {
      setError(errorMessage(error));
      setBusy(false);
    }
  }

  const activeValue = active?.scope.kind === "PLATFORM" ? active.scope.value
    : options.institutions.find(({ id }) => id === active?.scope.value)?.name;
  const activeSource = options.sources.find(({ id }) => id === active?.sourceId)?.name;

  return (
    <>
      <section className="panel spaced" aria-labelledby="batch-filters">
        <h2 id="batch-filters">Buscar cursos para o lote</h2>
        <form className="formgrid batch-form" onSubmit={submitFilters}>
          <label>
            Agrupar por
            <select value={kind} onChange={(event) => {
              setKind(event.target.value as BatchScope["kind"]);
              setValue("");
            }}>
              {Object.entries(batchScopeLabels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>
            {batchScopeLabels[kind]}
            <select required value={value} onChange={(event) => setValue(event.target.value)}>
              <option value="">Selecione</option>
              {scopeValues.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>
            Título do curso
            <input type="search" name="q" maxLength={100} />
          </label>
          <label>
            Fonte
            <select name="sourceId">
              <option value="">Todas</option>
              {options.sources.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>
            Situação editorial
            <select name="status">
              <option value="">Todas</option>
              {Object.entries(courseStatusLabels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <button className="btn" disabled={busy}>Buscar cursos</button>
        </form>
      </section>

      {error && <p ref={errorNotice} tabIndex={-1} className="notice batch-notice" role="alert">{error}</p>}
      {!results && busy && <p role="status">Buscando cursos…</p>}

      {results && active && (
        <section className="batch-results" aria-labelledby="batch-results">
          <h2 id="batch-results" ref={heading} tabIndex={-1}>Resultados da busca</h2>
          <p>{activeValue} · {results.total} {results.total === 1 ? "curso" : "cursos"}</p>
          {(active.q || activeSource || active.status) && (
            <p>Filtros aplicados {[active.q && `título contém “${active.q}”`, activeSource, active.status && courseStatusLabels[active.status]].filter(Boolean).join(", ")}.</p>
          )}
          {results.total > 0 && (
            <>
              <fieldset className="batch-choice" disabled={busy}>
                <legend>Modo de seleção</legend>
                <label className="check">
                  <input type="radio" name="batch-mode" checked={!all} onChange={() => setAll(false)} />
                  Escolher cursos manualmente
                </label>
                <label className="check">
                  <input type="radio" name="batch-mode" checked={all} disabled={results.total > results.previewLimit}
                    onChange={() => setAll(true)} />
                  Todos os {results.total} resultados da busca
                </label>
              </fieldset>
              {results.total > results.previewLimit && <p>Refine os filtros para incluir até {results.previewLimit.toLocaleString("pt-BR")} cursos em um lote.</p>}
              <p role="status" aria-live="polite" aria-atomic="true">
                {busy ? "Aguarde… " : ""}
                {visibleSelection} {visibleSelection === 1 ? "curso selecionado" : "cursos selecionados"}.
                {all && " A prévia vai registrar os resultados atuais da busca."}
              </p>

              {!all && (
                <div className="batch-actions">
                  <label className="check">
                    <input ref={selectPage} type="checkbox" checked={pageSelected} disabled={busy || pageIds.length === 0}
                      onChange={(event) => toggle(pageIds, event.target.checked)} />
                    Selecionar cursos desta página
                  </label>
                  <button type="button" className="outline" disabled={busy || selected.size === 0}
                    onClick={() => { setError(""); setSelected(new Set()); }}>Limpar seleção manual</button>
                </div>
              )}

              <ul className="batch-list" role="list" aria-label="Cursos nesta página">
                {results.courses.map((course) => (
                  <li className="panel" key={course.id}>
                    <h3><a href={`/admin/cursos/${encodeURIComponent(course.id)}/`}>{course.title}</a></h3>
                    <p>{courseStatusLabels[course.editorialStatus]} · Versão {course.version}</p>
                    <p>Ofertante {course.offeringInstitution?.name ?? "a confirmar"}. Certificadora {course.certifyingInstitution?.name ?? "a confirmar"}.</p>
                    <p>{course.source.platformName ?? course.source.name}</p>
                    {!all && (
                      <label className="check">
                        <input type="checkbox" checked={selected.has(course.id)} disabled={busy}
                          onChange={(event) => toggle([course.id], event.target.checked)} />
                        Selecionar {course.title}
                      </label>
                    )}
                  </li>
                ))}
              </ul>

              <nav className="pagination batch-actions" aria-label="Paginação dos resultados">
                <button className="outline" type="button" disabled={busy || results.page <= 1} onClick={() => void search(active, results.page - 1, false)}>Página anterior</button>
                <span>Página {results.page} de {maxPages}</span>
                <button className="outline" type="button" disabled={busy || results.page >= maxPages} onClick={() => void search(active, results.page + 1, false)}>Próxima página</button>
              </nav>

              <form className="panel spaced formgrid batch-form" onSubmit={preview}>
                <label>
                  Operação editorial
                  <select name="action" defaultValue="APPROVE">
                    <option value="APPROVE">Aprovar cursos aptos</option>
                    <option value="PUBLISH">Publicar cursos aprovados</option>
                  </select>
                </label>
                <button className="btn" disabled={busy || !visibleSelection}>Gerar prévia</button>
              </form>
            </>
          )}
          {results.total === 0 && <p>Nenhum curso encontrado. Ajuste os filtros e busque novamente.</p>}
        </section>
      )}
    </>
  );
}
