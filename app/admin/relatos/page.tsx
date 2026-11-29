import { requireAdmin } from "../../../src/modules/authentication/context";
import { listReports } from "../../../src/modules/reports/service";
import { ActionForm } from "../components";
export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<{ referencia?: string }>;
}) {
  const { csrf, user } = await requireAdmin();
  const input = (await searchParams).referencia;
  const reference = typeof input === "string" ? input.trim().slice(0, 100) : "";
  const reports = await listReports(reference);
  return (
    <>
      <h1>Relatos de informações incorretas</h1>
      <form className="formgrid">
        <label>
          Referência do relato
          <input name="referencia" defaultValue={reference} maxLength={100} />
        </label>
        <button className="btn">Buscar relato</button>
      </form>
      <p>
        Até 100 relatos mais recentes. O registro de uma resolução gera
        auditoria.
      </p>
      {reports.length === 0 && <p>Nenhum relato recebido.</p>}
      {reports.map((r) => (
        <section key={r.id} className="panel spaced">
          <h2>
            {r.category} · {r.status}
          </h2>
          <p>{r.message || "Sem mensagem adicional."}</p>
          <p>Referência {r.id}</p>
          <a href={"/admin/cursos/" + r.courseId + "/"}>
            Revisar curso relacionado
          </a>
          <ActionForm action="/api/admin/report/">
            <input type="hidden" name="csrf" value={csrf} />
            <input type="hidden" name="id" value={r.id} />
            <label>
              Status
              <select
                name="status"
                defaultValue={r.status === "NEW" ? "IN_REVIEW" : r.status}
              >
                <option>IN_REVIEW</option>
                <option>RESOLVED</option>
                <option>DISMISSED</option>
              </select>
            </label>
            {r.redactedAt ? (
              <>
                <p>Texto do relato e da resolução removido.</p>
                <input type="hidden" name="note" value="" />
              </>
            ) : (
              <label>
                Resolução
                <textarea
                  name="note"
                  required
                  maxLength={2000}
                  defaultValue={r.resolutionNote || ""}
                />
              </label>
            )}
            <button className="btn">Registrar resolução</button>
          </ActionForm>
          {user.role === "ADMIN" &&
            !r.redactedAt &&
            (r.message || r.resolutionNote) && (
              <details>
                <summary>Remover texto por privacidade</summary>
                <ActionForm action="/api/admin/report/redact/">
                  <input type="hidden" name="csrf" value={csrf} />
                  <input type="hidden" name="id" value={r.id} />
                  <label className="check">
                    <input
                      type="checkbox"
                      name="confirmed"
                      value="true"
                      required
                    />
                    Conferi o atendimento e confirmo a remoção da mensagem e da
                    resolução.
                  </label>
                  <button className="outline">Remover texto</button>
                </ActionForm>
              </details>
            )}
        </section>
      ))}
    </>
  );
}
