import Link from "next/link";
import { requireAdmin } from "../../../src/modules/authentication/context";
import { batchFilterOptions, listEditorialBatches } from "../../../src/modules/editorial/batches";
import { batchActionLabels, batchStatusLabels } from "../../../src/modules/editorial/batch-labels";
import { formatDateTime } from "../../../src/modules/editorial/labels";
import { BatchSelectionForm } from "./selection";

export const metadata = { title: "Operações em massa | Curso Público" };

export default async function BatchesPage({ searchParams }: { searchParams: Promise<{ historico?: string }> }) {
  const { user, csrf } = await requireAdmin();
  if (user.role === "OPERATOR") return <><h1>Operações em massa</h1><p>Área restrita a editores e administradores.</p></>;
  const requestedPage = Number((await searchParams).historico ?? 1);
  const page = Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 1000 ? requestedPage : 1;
  const [options, history] = await Promise.all([
    batchFilterOptions(user.id),
    listEditorialBatches(user.id, page),
  ]);
  const now = Date.now();
  return (
    <div className="batch-workspace">
      <h1>Operações em massa</h1>
      <p>Monte uma seleção para aprovar ou publicar cursos. Confira a prévia antes de confirmar.</p>
      <p><a href="#historico-lotes">Ir para o histórico de lotes</a></p>
      <BatchSelectionForm options={options} csrf={csrf} />
      <section className="batch-results" aria-labelledby="historico-lotes">
        <h2 id="historico-lotes">Histórico de lotes</h2>
        {history.rows.length ? (
          <ul className="batch-list" role="list">
            {history.rows.map((batch) => (
              <li className="panel" key={batch.id}>
                <h3><Link href={`/admin/lotes/${batch.id}/`}>{batchActionLabels[batch.action]} de {batch._count.items} {batch._count.items === 1 ? "curso" : "cursos"} em {formatDateTime(batch.createdAt)}</Link></h3>
                <p>{batch.status === "PREVIEW" && batch.expiresAt.getTime() <= now ? "Prévia expirada" : batchStatusLabels[batch.status]} · {batch.requestedBy.name}</p>
              </li>
            ))}
          </ul>
        ) : <p>Nenhum lote nesta página.</p>}
        {(page > 1 || history.hasNext) && (
          <nav className="pagination batch-actions" aria-label="Paginação do histórico">
            {page > 1 && <Link href={`?historico=${page - 1}#historico-lotes`}>Página anterior</Link>}
            <span>Página {page}</span>
            {history.hasNext && page < 1000 && <Link href={`?historico=${page + 1}#historico-lotes`}>Próxima página</Link>}
          </nav>
        )}
      </section>
    </div>
  );
}
