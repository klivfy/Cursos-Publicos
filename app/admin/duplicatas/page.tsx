import { adminPage, editorialScope, editorialScopeOptions, filterValue } from "../../../src/modules/editorial/scope";
import { duplicateStatusLabels, formatDateTime, label } from "../../../src/modules/editorial/labels";
import { ListPagination, ResultCount, ScopeFields } from "../list-controls";
import { requireAdmin } from "../../../src/modules/authentication/context";
import { listDuplicates } from "../../../src/modules/duplicates/service";
import { ActionForm } from "../components";
import { languageLabels } from "../../../src/modules/editorial/evidence";
export default async function Duplicates({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user, csrf } = await requireAdmin();
  const params = await searchParams;
  const scope = editorialScope(params);
  const state = filterValue(params.status);
  const status = Object.hasOwn(duplicateStatusLabels, state) ? state : "";
  const page = adminPage(params.p);
  const [{ rows, total }, options] = await Promise.all([listDuplicates(scope, status, page), editorialScopeOptions()]);
  return (
    <>
      <h1>Possíveis duplicatas</h1>
      <p>
        A pontuação orienta a revisão. Nenhuma sugestão mescla ou exclui
        registros automaticamente.
      </p>
      <form className="formgrid panel">
        <ScopeFields scope={scope} options={options} />
        <label>Situação da duplicata
          <select name="status" defaultValue={status}>
            <option value="">Todas as situações</option>
            {Object.entries(duplicateStatusLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <button className="btn">Filtrar duplicatas</button>
      </form>
      <ResultCount count={total} singular="sugestão encontrada" plural="sugestões encontradas" />
      {rows.length === 0 && <p>Nenhuma sugestão encontrada.</p>}
      {rows.map((r) => (
        <section className="panel spaced" key={r.id}>
          <h2>
            {r.score} pontos · {label(duplicateStatusLabels, r.status)}
          </h2>
          <ul>
            {[r.firstCourse, r.secondCourse].map((course) => (
              <li key={course.id}>
                <a href={"/admin/cursos/" + course.id + "/"}>{course.title}</a>
                <p>
                  {course.externalId} · {languageLabels[course.languageCode ?? ""] ?? "Idioma a confirmar"} ·{" "}
                  {course.registrationEnd ? formatDateTime(course.registrationEnd) : "Sem prazo"}
                </p>
              </li>
            ))}
          </ul>
          <h3>Motivos da sugestão</h3>
          {Array.isArray(r.reasons) && r.reasons.length > 0
            ? <ul>{r.reasons.map((reason) => <li key={String(reason)}>{String(reason)}</li>)}</ul>
            : <p>Sem motivo registrado.</p>}
          {user.role !== "OPERATOR" && (
            <ActionForm action="/api/admin/duplicate/">
              <input type="hidden" name="csrf" value={csrf} />
              <input type="hidden" name="id" value={r.id} />
              <label>
                Decisão
                <select name="status">
                  <option value="CONFIRMED">Confirmar duplicata</option>
                  <option value="DISMISSED">Descartar sugestão</option>
                </select>
              </label>
              <label>
                Justificativa
                <input name="reason" required maxLength={500} />
              </label>
              <button className="btn">Registrar decisão</button>
            </ActionForm>
          )}
        </section>
      ))}
      <ListPagination path="/admin/duplicatas/" params={{ ...scope, status }} page={page} total={total} />
    </>
  );
}
