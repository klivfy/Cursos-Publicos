import { requireAdmin } from "../../src/modules/authentication/context";
import { overview } from "../../src/modules/editorial/queries";
import { adminHref, editorialScope, editorialScopeOptions } from "../../src/modules/editorial/scope";
import { formatDateTime, importStatusLabels, label, roleLabels } from "../../src/modules/editorial/labels";
import { ScopeFields } from "./list-controls";

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await requireAdmin();
  const scope = editorialScope(await searchParams);
  const [stats, options] = await Promise.all([overview(scope), editorialScopeOptions()]);
  const link = (path: string, params: Record<string, string>) => adminHref(path, { ...params, ...scope });
  const review = link("/admin/cursos/", { status: "IN_REVIEW" });
  const indicators: [number, string, string][] = [
    [stats.published, "Publicados", link("/admin/cursos/", { publicacao: "vigente" })],
    [stats.review, "Em revisão", review],
    [stats.outdated, "Desatualizados", link("/admin/cursos/", { status: "OUTDATED" })],
    [stats.blocked, "Cursos com bloqueios", link("/admin/cursos/", { bloqueio: "todos" })],
    [stats.failed, "Fontes com falha", link("/admin/fontes/", { falha: "sim" })],
    [stats.reports, "Relatos novos", link("/admin/relatos/", { status: "NEW" })],
    [stats.duplicates, "Possíveis duplicatas", link("/admin/duplicatas/", { status: "PENDING" })],
  ];

  return <>
    <h1>Painel editorial</h1>
    <p>{user.name} · {label(roleLabels, user.role)}</p>
    <form className="formgrid panel">
      <ScopeFields scope={scope} options={options} />
      <div className="controls full">
        <button className="btn">Filtrar indicadores</button>
        {(scope.instituicao || scope.fonte) && <a href="/admin/">Limpar filtros</a>}
      </div>
    </form>
    <dl className="kpis">
      {indicators.map(([value, name, href]) => (
        <div className="kpi" key={name}>
          <dt><a href={href} aria-label={`${name}: ${value}`}>{name}</a></dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
    {user.role === "ADMIN" && <p><a href="/admin/privacidade/">Gerenciar privacidade</a></p>}
    <h2>Última importação</h2>
    <p>{stats.last
      ? `${label(importStatusLabels, stats.last.status)} em ${formatDateTime(stats.last.startedAt)}`
      : "Nenhuma importação registrada."}</p>
    <a className="btn" href={review}>Abrir fila de revisão</a>
  </>;
}
