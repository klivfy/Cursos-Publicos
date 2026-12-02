import { adminPage, editorialScope, editorialScopeOptions, filterValue } from "../../../src/modules/editorial/scope";
import { label, reportStatusLabels } from "../../../src/modules/editorial/labels";
import { ListPagination, ResultCount, ScopeFields } from "../list-controls";
const reportKinds: Record<string, string> = {
  OUTDATED: "Informação desatualizada", BROKEN_LINK: "Link com problema",
  INCORRECT_REQUIREMENT: "Requisito incorreto", REGISTRATION_CLOSED: "Inscrições encerradas",
  DUPLICATE: "Possível duplicata", OTHER: "Outro",
};
import { requireAdmin } from "../../../src/modules/authentication/context";
import { listReports } from "../../../src/modules/reports/service";
import { ActionForm } from "../components";
export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { csrf, user } = await requireAdmin();
  const params = await searchParams;
  const scope = editorialScope(params);
  const reference = filterValue(params.referencia);
  const state = filterValue(params.status);
  const status = Object.hasOwn(reportStatusLabels, state) ? state : "";
  const page = adminPage(params.p);
  const [{ rows: reports, total }, options] = await Promise.all([
    listReports(scope, reference, status, page), editorialScopeOptions(),
  ]);
  return (
    <>
      <h1>Relatos de informações incorretas</h1>
      <form className="formgrid panel">
        <label>
          Referência do relato
          <input name="referencia" defaultValue={reference} maxLength={100} />
        </label>
        <label>Situação do relato
          <select name="status" defaultValue={status}>
            <option value="">Todas as situações</option>
            {Object.entries(reportStatusLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <ScopeFields scope={scope} options={options} />
        <button className="btn">Buscar relato</button>
      </form>
      <ResultCount count={total} singular="relato encontrado" plural="relatos encontrados" />
      {reports.length === 0 && <p>Nenhum relato recebido.</p>}
      {reports.map((r) => (
        <section key={r.id} className="panel spaced">
          <h2>
            {label(reportKinds, r.category)} · {label(reportStatusLabels, r.status)}
          </h2>
          <p>{r.message || "Sem mensagem adicional."}</p>
          <p>Referência {r.id}</p>
          <a href={"/admin/cursos/" + r.courseId + "/"}>
            Revisar curso relacionado
          </a>
          <ActionForm action="/api/admin/report/">
            <input type="hidden" name="csrf" value={csrf} />
            <input type="hidden" name="id" value={r.id} />
            <label>
              Status
              <select
                name="status"
                defaultValue={r.status === "NEW" ? "IN_REVIEW" : r.status}
              >
                <option value="IN_REVIEW">{reportStatusLabels.IN_REVIEW}</option>
                <option value="RESOLVED">{reportStatusLabels.RESOLVED}</option>
                <option value="DISMISSED">{reportStatusLabels.DISMISSED}</option>
              </select>
            </label>
            {r.redactedAt ? (
              <>
                <p>Texto do relato e da resolução removido.</p>
                <input type="hidden" name="note" value="" />
              </>
            ) : (
              <label>
                Resolução
                <textarea
                  name="note"
                  required
                  maxLength={2000}
                  defaultValue={r.resolutionNote || ""}
                />
              </label>
            )}
            <button className="btn">Registrar resolução</button>
          </ActionForm>
          {user.role === "ADMIN" &&
            !r.redactedAt &&
            (r.message || r.resolutionNote) && (
              <details>
                <summary>Remover texto por privacidade</summary>
                <ActionForm action="/api/admin/report/redact/">
                  <input type="hidden" name="csrf" value={csrf} />
                  <input type="hidden" name="id" value={r.id} />
                  <label className="check">
                    <input
                      type="checkbox"
                      name="confirmed"
                      value="true"
                      required
                    />
                    Conferi o atendimento e confirmo a remoção da mensagem e da
                    resolução.
                  </label>
                  <button className="outline">Remover texto</button>
                </ActionForm>
              </details>
            )}
        </section>
      ))}
      <ListPagination path="/admin/relatos/" params={{ ...scope, status, referencia: reference }} page={page} total={total} />
    </>
  );
}
