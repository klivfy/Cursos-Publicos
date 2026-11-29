import { requireAdmin } from "../../src/modules/authentication/context";
import { overview } from "../../src/modules/editorial/queries";
import { Logout } from "./components";
export default async function Dashboard() {
  const { user, csrf } = await requireAdmin();
  const stats = await overview();
  return (
    <>
      <h1>Painel editorial</h1>
      <p>
        {user.name} · {user.role}
      </p>
      <Logout csrf={csrf} />
      <div className="cards">
        {[
          [stats.published, "Publicados"],
          [stats.review, "Em revisão"],
          [stats.outdated, "Desatualizados"],
          [stats.failed, "Fontes com falha"],
          [stats.reports, "Relatos novos"],
          [stats.duplicates, "Possíveis duplicatas"],
        ].map(([value, label]) => (
          <section className="panel" key={label}>
            <h2>{label}</h2>
            <strong>{value}</strong>
          </section>
        ))}
      </div>
      {user.role === "ADMIN" && (
        <p>
          <a href="/admin/privacidade/">Gerenciar privacidade</a>
        </p>
      )}
      <h2>Última importação</h2>
      <p>
        {stats.last
          ? stats.last.status + " · " + stats.last.startedAt.toISOString()
          : "Nenhuma importação registrada."}
      </p>
      <a className="btn" href="/admin/cursos/?status=IN_REVIEW">
        Abrir fila de revisão
      </a>
    </>
  );
}
