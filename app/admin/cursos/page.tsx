import { requireAdmin } from "../../../src/modules/authentication/context";
import { editorialCourses } from "../../../src/modules/editorial/queries";
import { listManualReviewSources } from "../../../src/modules/sources/service";
import { ActionForm } from "../components";
export default async function Courses({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; p?: string }>;
}) {
  const { csrf } = await requireAdmin();
  const params = await searchParams;
  const page = Number(params.p) || 1;
  const [courses, manualSources] = await Promise.all([
    editorialCourses(params.q || "", params.status || "", page),
    listManualReviewSources(),
  ]);
  return (
    <>
      <h1>Cursos</h1>
      {manualSources.length > 0 && (
        <details className="panel spaced">
          <summary>Cadastrar rascunho</summary>
          <ActionForm
            action="/api/admin/course/create/"
            refresh={false}
            courseCreated
          >
            <input type="hidden" name="csrf" value={csrf} />
            <label>
              Fonte oficial
              <select name="sourceId" required>
                {manualSources.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Identificador na fonte
              <input
                name="externalId"
                required
                maxLength={100}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                aria-describedby="manual-course-id-help"
              />
            </label>
            <p id="manual-course-id-help">
              Use letras minúsculas, números e hífens entre palavras.
            </p>
            <label>
              Título
              <input name="title" required minLength={3} maxLength={250} />
            </label>
            <label>
              Área
              <input name="knowledgeArea" required maxLength={150} />
            </label>
            <label>
              URL oficial
              <input name="officialUrl" type="url" required maxLength={500} />
            </label>
            <label>
              Observação da fonte
              <textarea name="observation" required maxLength={1500} />
            </label>
            <button className="btn">Criar rascunho</button>
          </ActionForm>
        </details>
      )}
      <form className="formgrid">
        <label>
          Buscar curso
          <input name="q" defaultValue={params.q} />
        </label>
        <label>
          Situação editorial
          <select name="status" defaultValue={params.status || ""}>
            {[
              "",
              "IMPORTED",
              "IN_REVIEW",
              "APPROVED",
              "PUBLISHED",
              "OUTDATED",
              "REJECTED",
              "ARCHIVED",
            ].map((s) => (
              <option key={s} value={s}>
                {s || "Todas"}
              </option>
            ))}
          </select>
        </label>
        <button className="btn">Buscar</button>
      </form>
      <div className="admin-list">
        {courses.map((c) => (
          <article className="panel" key={c.id}>
            <h2>
              <a href={"/admin/cursos/" + c.id + "/"}>{c.title}</a>
            </h2>
            <p>
              {c.institution.name} · {c.editorialStatus}
              {c.demo ? " · Demonstração" : ""}
            </p>
          </article>
        ))}
      </div>
      {!courses.length && <p>Nenhum curso encontrado.</p>}
      <nav className="pagination" aria-label="Paginação">
        {page > 1 && (
          <a
            href={"?" + new URLSearchParams({ ...params, p: String(page - 1) })}
          >
            Anterior
          </a>
        )}
        {courses.length === 30 && (
          <a
            href={"?" + new URLSearchParams({ ...params, p: String(page + 1) })}
          >
            Próxima
          </a>
        )}
      </nav>
    </>
  );
}
