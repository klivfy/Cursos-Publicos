import type { EditorialStatus } from "@prisma/client";
import { editorialStatusLabels } from "../../../src/modules/editorial/labels";
import { blockerFilter, blockerLabels } from "../../../src/modules/editorial/queue";
import { adminPage, editorialScope, editorialScopeOptions, filterValue } from "../../../src/modules/editorial/scope";
import { ListPagination, ResultCount, ScopeFields } from "../list-controls";
import { requireAdmin } from "../../../src/modules/authentication/context";
import { editorialCourses } from "../../../src/modules/editorial/queries";
import { listManualReviewSources } from "../../../src/modules/sources/service";
import { ActionForm } from "../components";
export default async function Courses({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { csrf, user } = await requireAdmin();
  const params = await searchParams;
  const page = adminPage(params.p);
  const scope = editorialScope(params);
  const q = filterValue(params.q);
  const state = filterValue(params.status);
  const status = Object.hasOwn(editorialStatusLabels, state) ? state as EditorialStatus : undefined;
  const published = params.publicacao === "vigente";
  const missing = params.ausente === "sim";
  const blocker = blockerFilter(filterValue(params.bloqueio));
  const [courses, manualSources, options] = await Promise.all([
    editorialCourses(scope, q, status, published, blocker, page, missing),
    listManualReviewSources(),
    editorialScopeOptions(),
  ]);
  return (
    <>
      <h1>Cursos</h1>
      {user.role !== "OPERATOR" && <p><a className="outline" href="/admin/lotes/">Operações em massa</a></p>}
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
      <form className="formgrid panel spaced">
        <label>Buscar curso
          <input name="q" defaultValue={q} maxLength={100} />
        </label>
        <label>Situação editorial
          <select name="status" defaultValue={status ?? ""}>
            <option value="">Todas as situações</option>
            {Object.entries(editorialStatusLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <ScopeFields scope={scope} options={options} />
        <label>Bloqueio para publicação
          <select name="bloqueio" defaultValue={blocker ?? ""}>
            <option value="">Todos os cursos</option>
            {Object.entries(blockerLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" name="publicacao" value="vigente" defaultChecked={published} />
          Somente com publicação vigente
        </label>
        <label className="check">
          <input type="checkbox" name="ausente" value="sim" defaultChecked={missing} />
          Ausentes em pelo menos duas coletas completas
        </label>
        <div className="controls full">
          <button className="btn">Buscar</button>
          <a href="/admin/cursos/">Limpar filtros</a>
        </div>
      </form>
      <ResultCount count={courses.total} singular="curso encontrado" plural="cursos encontrados" />
      <div className="admin-list">
        {courses.rows.map((course) => (
          <article className="panel" key={course.id}>
            <h2><a href={`/admin/cursos/${course.id}/`}>{course.title}</a></h2>
            <p>{course.institution.name} · {course.source.name} · {editorialStatusLabels[course.editorialStatus]}
              {course.demo && " · Demonstração"}
              {course.publishedAt && !course.archivedAt && " · Publicação vigente"}
            </p>
            {course.issues.length > 0 && <ul>{course.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
          </article>
        ))}
      </div>
      {!courses.rows.length && <p>Nenhum curso encontrado nesta página.</p>}
      <ListPagination path="/admin/cursos/" total={courses.total} page={page}
        params={{ ...scope, q, status, bloqueio: blocker, publicacao: published ? "vigente" : undefined, ausente: missing ? "sim" : undefined }} />
    </>
  );
}
