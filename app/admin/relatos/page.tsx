import { adminHref, editorialScopeOptions } from "../../../src/modules/editorial/scope";
import { formatDateTime, label, reportStatusLabels } from "../../../src/modules/editorial/labels";
import { ListPagination, ResultCount, ScopeFields } from "../list-controls";
import { reportCategories } from "../../../public/js/report-categories";
import { requireAdmin } from "../../../src/modules/authentication/context";
import { reportFilters, reportQueue } from "../../../src/modules/reports/queue";

export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireAdmin();
  const filters = reportFilters(await searchParams, user.role === "ADMIN");
  const { scope, reference, course, status, category, from, until, page, retention } = filters;
  const [{ rows, total, counts }, options] = await Promise.all([
    reportQueue(filters), editorialScopeOptions(),
  ]);
  const query = { ...scope, status, referencia: reference, curso: course, categoria: category, inicio: from, fim: until, retencao: retention ? "1" : undefined };
  return (
    <>
      <h1>Relatos de informações incorretas</h1>
      <form className="formgrid panel">
        <label>Referência do relato
          <input name="referencia" defaultValue={reference} maxLength={100} />
        </label>
        <label>Curso
          <input name="curso" defaultValue={course} maxLength={100} placeholder="Título ou identificador" />
        </label>
        <label>Situação do relato
          <select name="status" defaultValue={status}>
            <option value="">Todas as situações</option>
            {Object.entries(reportStatusLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <label>Motivo
          <select name="categoria" defaultValue={category}>
            <option value="">Todos os motivos</option>
            {Object.entries(reportCategories).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <label>Recebido a partir de
          <input name="inicio" type="date" defaultValue={from} />
        </label>
        <label>Recebido até
          <input name="fim" type="date" defaultValue={until} />
        </label>
        <ScopeFields scope={scope} options={options} />
        {user.role === "ADMIN" && (
          <label className="check full">
            <input type="checkbox" name="retencao" value="1" defaultChecked={retention} />
            Somente relatos com texto no prazo de revisão de retenção
          </label>
        )}
        <div className="controls full">
          <button className="btn">Buscar relatos</button>
          <a href="/admin/relatos/">Limpar filtros</a>
        </div>
      </form>
      {!filters.valid ? <p className="error" role="alert">Confira o intervalo de datas.</p> : (
        <>
          <dl className="kpis" aria-label="Contagem por situação">
            {Object.entries(counts).map(([value, count]) => (
              <div className="kpi" key={value}>
                <dt><a href={adminHref("/admin/relatos/", { ...query, status: value })}
                  aria-current={value === status ? "page" : undefined}>{reportStatusLabels[value]}</a></dt>
                <dd>{count}</dd>
              </div>
            ))}
          </dl>
          <ResultCount count={total} singular="relato encontrado" plural="relatos encontrados" />
          {rows.length === 0 && <p>Nenhum relato corresponde aos filtros.</p>}
          <div className="admin-list">
            {rows.map((report) => (
              <article key={report.id} className="panel">
                <h2><a href={`/admin/relatos/${report.id}/`}>{report.course.title}</a></h2>
                <p>{label(reportCategories, report.category)} · {label(reportStatusLabels, report.status)}</p>
                <p>{report.course.source.name} · Recebido em {formatDateTime(report.createdAt)}</p>
                {report.reviewedAt && <p>Última decisão em {formatDateTime(report.reviewedAt)}</p>}
                <p>Referência {report.id}</p>
              </article>
            ))}
          </div>
          <ListPagination path="/admin/relatos/" params={query} page={page} total={total} />
        </>
      )}
    </>
  );
}
