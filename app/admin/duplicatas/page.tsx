import { requireAdmin } from "../../../src/modules/authentication/context";
import { listDuplicates } from "../../../src/modules/duplicates/service";
import { ActionForm } from "../components";
export default async function Duplicates() {
  const { user, csrf } = await requireAdmin();
  const { rows, courses } = await listDuplicates();
  return (
    <>
      <h1>Possíveis duplicatas</h1>
      <p>
        A pontuação orienta a revisão. Nenhuma sugestão mescla ou exclui
        registros automaticamente.
      </p>
      {rows.length === 0 && <p>Nenhuma sugestão encontrada.</p>}
      {rows.map((r) => (
        <section className="panel spaced" key={r.id}>
          <h2>
            {r.score} pontos · {r.status}
          </h2>
          <ul>
            {[r.firstCourseId, r.secondCourseId].map((id) => (
              <li key={id}>
                <a href={"/admin/cursos/" + id + "/"}>
                  {courses.find((c) => c.id === id)?.title || "Revisar curso"}
                </a>
                <p>
                  {courses.find((c) => c.id === id)?.modality} ·{" "}
                  {courses
                    .find((c) => c.id === id)
                    ?.registrationEnd?.toISOString() || "Sem prazo"}
                </p>
              </li>
            ))}
          </ul>
          <pre>{JSON.stringify(r.reasons, null, 2)}</pre>
          {user.role !== "OPERATOR" && (
            <ActionForm action="/api/admin/duplicate/">
              <input type="hidden" name="csrf" value={csrf} />
              <input type="hidden" name="id" value={r.id} />
              <label>
                Decisão
                <select name="status">
                  <option value="CONFIRMED">Confirmar duplicata</option>
                  <option value="DISMISSED">Descartar sugestão</option>
                </select>
              </label>
              <label>
                Justificativa
                <input name="reason" required maxLength={500} />
              </label>
              <button className="btn">Registrar decisão</button>
            </ActionForm>
          )}
        </section>
      ))}
    </>
  );
}
