import { requireAdmin } from "../../src/modules/authentication/context";
import { overview } from "../../src/modules/editorial/queries";
import {
  formatDateTime,
  importStatusLabels,
  label,
  roleLabels,
} from "../../src/modules/editorial/labels";
export default async function Dashboard() {
  const { user } = await requireAdmin();
  const stats = await overview();
  // "Publicados" conta cursos com publicação vigente, inclusive os que voltaram
  // para revisão; nenhum filtro da lista reproduz esse número, então sem link.
  const indicators: [number, string, string | null][] = [
    [stats.published, "Publicados", null],
    [stats.review, "Em revisão", "/admin/cursos/?status=IN_REVIEW"],
    [stats.outdated, "Desatualizados", "/admin/cursos/?status=OUTDATED"],
    [stats.failed, "Fontes com falha", "/admin/fontes/"],
    [stats.reports, "Relatos novos", "/admin/relatos/"],
    [stats.duplicates, "Possíveis duplicatas", "/admin/duplicatas/"],
  ];
  return (
    <>
      <h1>Painel editorial</h1>
      <p>
        {user.name} · {label(roleLabels, user.role)}
      </p>
      <dl className="kpis">
        {indicators.map(([value, name, href]) => (
          <div className="kpi" key={name}>
            <dt>
              {href ? (
                <a href={href} aria-label={`${name}: ${value}`}>
                  {name}
                </a>
              ) : (
                name
              )}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {user.role === "ADMIN" && (
        <p>
          <a href="/admin/privacidade/">Gerenciar privacidade</a>
        </p>
      )}
      <h2>Última importação</h2>
      <p>
        {stats.last
          ? `${label(importStatusLabels, stats.last.status)} em ${formatDateTime(stats.last.startedAt)}`
          : "Nenhuma importação registrada."}
      </p>
      <a className="btn" href="/admin/cursos/?status=IN_REVIEW">
        Abrir fila de revisão
      </a>
    </>
  );
}
