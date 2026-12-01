import { adminHref, adminPageSize, type EditorialScope, type editorialScopeOptions } from "../../src/modules/editorial/scope";

export function ScopeFields({ scope, options }: {
  scope: EditorialScope; options: Awaited<ReturnType<typeof editorialScopeOptions>>;
}) {
  const [institutions, sources] = options;
  return <>
    <label>Instituição no catálogo
      <select name="instituicao" defaultValue={scope.instituicao ?? ""}>
        <option value="">Todas as instituições</option>
        {institutions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <label>Fonte
      <select name="fonte" defaultValue={scope.fonte ?? ""}>
        <option value="">Todas as fontes</option>
        {sources.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  </>;
}

export function ResultCount({ count, singular, plural }: { count: number; singular: string; plural: string }) {
  return <p className="admin-result-count" aria-live="polite">{count} {count === 1 ? singular : plural}</p>;
}

export function ListPagination({ path, params, page, total }: {
  path: string; params: Record<string, string | undefined>; page: number; total: number;
}) {
  const last = Math.ceil(total / adminPageSize);
  if (last <= 1 && page <= 1) return null;
  const href = (p: number) => adminHref(path, { ...params, p: p > 1 ? String(p) : undefined });
  return <nav className="controls admin-list-pagination" aria-label="Paginação">
    {page > 1 && <a href={href(page - 1)}>Página anterior</a>}
    {page <= last && <span>Página {page} de {last}</span>}
    {page < last && <a href={href(page + 1)}>Próxima página</a>}
  </nav>;
}
