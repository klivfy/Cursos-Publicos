import { AppError } from "../../../src/lib/security";
import { auditActions, auditEntities, auditFilters, searchAudit } from "../../../src/modules/audit/search";
import { requireAdmin } from "../../../src/modules/authentication/context";
import { formatDateTime } from "../../../src/modules/editorial/labels";
import { adminHref } from "../../../src/modules/editorial/scope";
import { ListPagination, ResultCount } from "../list-controls";

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await requireAdmin();
  const filters = auditFilters(await searchParams);
  if (user.role !== "ADMIN") return <><h1>Auditoria</h1><p>A auditoria é restrita à administração.</p></>;

  const search = {
    acao: filters.action, entidade: filters.type, referencia: filters.reference,
    inicio: filters.from, fim: filters.until,
  };
  let result: Awaited<ReturnType<typeof searchAudit>> | null = null;
  if (filters.valid) {
    try {
      result = await searchAudit(user.id, filters);
    } catch (error) {
      if (error instanceof AppError && error.status === 403)
        return <><h1>Auditoria</h1><p>A auditoria é restrita à administração.</p></>;
      throw error;
    }
  }

  return <>
    <h1>Auditoria</h1>
    <form className="formgrid panel">
      <label>Ação
        <select name="acao" defaultValue={filters.action}>
          <option value="">Todas as ações</option>
          {Object.entries(auditActions).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      <label>Entidade
        <select name="entidade" defaultValue={filters.type}>
          <option value="">Todas as entidades</option>
          {Object.entries(auditEntities).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>
      <label>Data inicial em UTC
        <input type="date" name="inicio" defaultValue={filters.from} />
      </label>
      <label>Data final em UTC
        <input type="date" name="fim" defaultValue={filters.until} />
      </label>
      <label>Referência técnica
        <input name="referencia" defaultValue={filters.reference} maxLength={100} aria-describedby="audit-reference-help" />
      </label>
      <p id="audit-reference-help">Use o identificador exato de um curso, lote, duplicata, fonte ou importação.</p>
      <div className="controls full"><button className="btn">Buscar eventos</button><a href="/admin/auditoria/">Limpar filtros</a></div>
    </form>
    {!result ? <p role="alert">Confira as opções e o intervalo de datas.</p> : <>
      <ResultCount count={result.total} singular="evento encontrado" plural="eventos encontrados" />
      {result.total > 0 && result.total <= 1000 && <p>
        <a href={adminHref("/api/admin/auditoria/exportar/", search)}>Baixar CSV da auditoria</a>
      </p>}
      {result.total > 1000 && <p>Refine os filtros para exportar até 1.000 eventos.</p>}
      {result.rows.length > 0 && <p className="fine">Horários exibidos em Brasília. O CSV registra horários em UTC.</p>}
      <ul className="admin-list audit-results" role="list">
        {result.rows.map((row) => <li key={row.id} className="panel">
          <h2>{row.action}</h2>
          <p>{row.entity} · <time dateTime={row.createdAt.toISOString()}>{formatDateTime(row.createdAt)}</time></p>
          {row.reference && <p>Referência <code>{row.reference}</code></p>}
        </li>)}
      </ul>
      {!result.rows.length && <p>Nenhum evento nesta página.</p>}
      <ListPagination path="/admin/auditoria/" params={search} page={filters.page} total={result.total} />
    </>}
  </>;
}
