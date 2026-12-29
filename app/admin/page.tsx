import { requireAdmin } from "../../src/modules/authentication/context";
import { overview } from "../../src/modules/editorial/queries";
import { adminHref, editorialScope, editorialScopeOptions } from "../../src/modules/editorial/scope";
import { formatDateTime, importStatusLabels, label, roleLabels } from "../../src/modules/editorial/labels";
import { ScopeFields } from "./list-controls";

type Indicator = [number, string, string];

function Indicators({ items }: { items: Indicator[] }) {
  return <dl className="kpis">
    {items.map(([value, name, href]) => (
      <div className="kpi" key={name}>
        <dt><a href={href} aria-label={`${name}: ${value}`}>{name}</a></dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await requireAdmin();
  const scope = editorialScope(await searchParams);
  const [stats, options] = await Promise.all([overview(scope), editorialScopeOptions()]);
  const link = (path: string, params: Record<string, string>) => adminHref(path, { ...params, ...scope });
  const review = link("/admin/cursos/", { status: "IN_REVIEW" });
  const queue: Indicator[] = [
    [stats.review, "Em revisão", review],
    [stats.reports, "Relatos novos", link("/admin/relatos/", { status: "NEW" })],
    [stats.failed, "Fontes com falha", link("/admin/fontes/", { falha: "sim" })],
    [stats.duplicates, "Possíveis duplicatas", link("/admin/duplicatas/", { status: "PENDING" })],
    [stats.outdated, "Desatualizados", link("/admin/cursos/", { status: "OUTDATED" })],
  ];
  const catalog: Indicator[] = [
    [stats.published, "Publicados", link("/admin/cursos/", { publicacao: "vigente" })],
    [stats.blocked, "Cursos com bloqueios", link("/admin/cursos/", { bloqueio: "todos" })],
  ];

  return <>
    <h1>Painel editorial</h1>
    <p>{user.name} · {label(roleLabels, user.role)}</p>
    {(scope.instituicao || scope.fonte) && <p>Números filtrados por instituição ou fonte. <a href="/admin/">Limpar filtros</a></p>}
    <h2>Fila de trabalho</h2>
    <p><a className="btn" href={review}>Abrir fila de revisão</a></p>
    <Indicators items={queue} />
    <h2>Catálogo</h2>
    <Indicators items={catalog} />
    <form className="formgrid panel">
      <ScopeFields scope={scope} options={options} />
      <div className="controls full">
        <button className="btn">Filtrar indicadores</button>
      </div>
    </form>
    <h2>Última importação</h2>
    <p>{stats.last
      ? `${label(importStatusLabels, stats.last.status)} em ${formatDateTime(stats.last.startedAt)}`
      : "Nenhuma importação registrada."}</p>
    {user.role === "ADMIN" && <p><a href="/admin/privacidade/">Gerenciar privacidade</a></p>}
  </>;
}
