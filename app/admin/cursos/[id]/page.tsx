import { requireAdmin } from "../../../../src/modules/authentication/context";
import { editorialDetail } from "../../../../src/modules/editorial/queries";
import { publicationErrors } from "../../../../src/modules/courses/rules";
import { ActionForm } from "../../components";
const labels: Record<string, string> = {
  review: "Enviar para aprovação",
  discard: "Descartar rascunho e manter publicação",
  approve: "Aprovar",
  publish: "Publicar",
  archive: "Arquivar",
  reject: "Rejeitar",
  outdated: "Marcar desatualizado",
};
export default async function Course({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user, csrf } = await requireAdmin();
  const { course: c, raw } = await editorialDetail((await params).id);
  const pending = publicationErrors({ ...c, editorialStatus: "APPROVED" });
  const fields = (
    <>
      <input type="hidden" name="csrf" value={csrf} />
      <input type="hidden" name="courseId" value={c.id} />
      <input type="hidden" name="version" value={c.version} />
    </>
  );
  const previous =
    c.publishedData &&
    typeof c.publishedData === "object" &&
    !Array.isArray(c.publishedData)
      ? c.publishedData
      : {};
  return (
    <>
      <p>
        <a href="/admin/cursos/">Cursos</a> / Revisão
      </p>
      <h1>{c.title}</h1>
      <p>
        {c.editorialStatus} · versão {c.version}
        {c.demo ? " · Dados demonstrativos" : ""}
      </p>
      <section className="panel">
        <h2>Editar rascunho</h2>
        <p>
          Você pode salvar a revisão parcial e completar os dados pendentes
          depois.
        </p>
        <ActionForm action="/api/admin/course/">
          {fields}
          <input type="hidden" name="action" value="edit" />
          <label>
            Título
            <input
              name="title"
              defaultValue={c.title}
              required
              maxLength={250}
            />
          </label>
          <label>
            Resumo
            <textarea
              name="summary"
              defaultValue={c.summary}
              maxLength={3000}
            />
          </label>
          <label>
            Descrição
            <textarea
              name="description"
              defaultValue={c.description}
              maxLength={6000}
            />
          </label>
          <label>
            URL oficial
            <input
              name="officialUrl"
              type="url"
              defaultValue={c.officialUrl || ""}
            />
          </label>
          <label>
            Gratuidade
            <select name="free" defaultValue={String(c.free)}>
              <option value="true">Gratuito</option>
              <option value="false">Pago</option>
              <option value="null">A confirmar</option>
            </select>
          </label>
          <label>
            Modalidade
            <select name="modality" defaultValue={c.modality || ""}>
              <option value="">A confirmar</option>
              <option value="ONLINE">On-line</option>
              <option value="IN_PERSON">Presencial</option>
              <option value="HYBRID">Híbrido</option>
            </select>
          </label>
          <label>
            Forma de ingresso
            <select name="admissionMethod" defaultValue={c.admissionMethod}>
              {[
                "NONE",
                "FIRST_COME",
                "LOTTERY",
                "ENTRANCE_EXAM",
                "TEST",
                "CURRICULUM_REVIEW",
                "INTERVIEW",
                "OTHER",
                "UNKNOWN",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Avaliação para ingresso
            <select
              name="admissionAssessment"
              defaultValue={String(c.admissionAssessment)}
            >
              <option value="false">Não</option>
              <option value="true">Sim</option>
              <option value="null">A confirmar</option>
            </select>
          </label>
          <label>
            Sorteio
            <select name="lottery" defaultValue={String(c.lottery)}>
              <option value="false">Não</option>
              <option value="true">Sim</option>
            </select>
          </label>
          <label>
            Situação da inscrição
            <select
              name="registrationStatus"
              defaultValue={c.registrationStatus}
            >
              {[
                "UPCOMING",
                "OPEN",
                "CLOSING_SOON",
                "CONTINUOUS",
                "WAITLIST",
                "CLOSED",
                "SUSPENDED",
                "UNCONFIRMED",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Inscrições até (UTC)
            <input
              type="datetime-local"
              name="registrationEnd"
              defaultValue={c.registrationEnd?.toISOString().slice(0, 16) || ""}
            />
          </label>
          <label>
            Fluxo contínuo
            <select
              name="continuousEnrollment"
              defaultValue={String(c.continuousEnrollment)}
            >
              <option value="false">Não</option>
              <option value="true">Sim</option>
            </select>
          </label>
          <label>
            Evidência do ingresso
            <textarea
              name="evidenceExcerpt"
              defaultValue={c.evidenceExcerpt || ""}
              maxLength={1500}
            />
          </label>
          <label>
            Localização da evidência
            <input
              name="evidenceLocation"
              defaultValue={c.evidenceLocation || ""}
              maxLength={500}
            />
          </label>
          <label>
            Verificado em (UTC)
            <input
              name="verifiedAt"
              type="datetime-local"
              defaultValue={c.verifiedAt?.toISOString().slice(0, 16) || ""}
            />
          </label>
          <label>
            Carga horária
            <input
              name="workloadHours"
              type="number"
              min={1}
              max={10000}
              defaultValue={c.workloadHours ?? ""}
            />
          </label>
          <label>
            Certificado
            <select name="certificate" defaultValue={String(c.certificate)}>
              <option value="true">Sim</option>
              <option value="false">Não</option>
              <option value="null">A confirmar</option>
            </select>
          </label>
          {(
            [
              ["knowledgeArea", "Área"],
              ["courseAssessmentType", "Avaliação durante o curso"],
              ["certificateRequirements", "Requisitos para certificado"],
              ["targetAudience", "Público"],
              ["minimumEducation", "Escolaridade mínima"],
              ["prerequisites", "Pré-requisitos"],
              ["accessibilityInfo", "Informações de acessibilidade"],
              ["city", "Cidade"],
              ["stateCode", "Estado"],
            ] as const
          ).map(([name, label]) => (
            <label key={name}>
              {label}
              <input
                name={name}
                defaultValue={c[name] || ""}
                maxLength={
                  name === "courseAssessmentType"
                    ? 100
                    : name === "stateCode"
                      ? 30
                      : 150
                }
              />
            </label>
          ))}
          {(
            [
              ["registrationStart", "Início das inscrições"],
              ["courseStart", "Início do curso"],
              ["courseEnd", "Fim do curso"],
            ] as const
          ).map(([name, label]) => (
            <label key={name}>
              {label} (UTC)
              <input
                name={name}
                type="datetime-local"
                defaultValue={c[name]?.toISOString().slice(0, 16) || ""}
              />
            </label>
          ))}
          <label>
            Justificativa
            <input name="reason" required maxLength={500} />
          </label>
          <button className="btn">Salvar rascunho</button>
        </ActionForm>
      </section>
      <section className="panel spaced">
        <h2>Decisão editorial</h2>
        <section aria-labelledby="publication-check">
          <h3 id="publication-check">Conferência para publicação</h3>
          {pending.length ? (
            <>
              <p>Complete o rascunho antes de aprovar.</p>
              <ul>
                {pending.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </>
          ) : (
            <p>
              Campos obrigatórios preenchidos. Confira os requisitos na fonte
              antes de aprovar.
            </p>
          )}
        </section>
        <ActionForm action="/api/admin/course/">
          {fields}
          <label>
            Ação
            <select name="action">
              {Object.entries(labels)
                .filter(([key]) => user.role !== "OPERATOR" || key === "review")
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Justificativa da decisão
            <input name="reason" required maxLength={500} />
          </label>
          <label className="check">
            <input type="checkbox" name="confirmed" value="true" required />
            Conferi as informações e confirmo esta decisão.
          </label>
          <button className="btn">Registrar decisão</button>
        </ActionForm>
      </section>
      <section className="panel spaced">
        <h2>Comparação com a publicação</h2>
        <dl className="table">
          {[
            "title",
            "free",
            "admissionMethod",
            "admissionAssessment",
            "lottery",
            "modality",
            "registrationEnd",
            "officialUrl",
            "evidenceExcerpt",
          ].map((key) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>
                <strong>Publicado</strong>
                <p>{String(previous[key] ?? "Ainda não publicado")}</p>
                <strong>Rascunho</strong>
                <p>{String(c[key as keyof typeof c] ?? "Não informado")}</p>
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="panel spaced">
        <h2>Fonte e conteúdo original</h2>
        <p>{c.source.name}</p>
        {c.officialUrl?.startsWith("https://") && (
          <a href={c.officialUrl} target="_blank" rel="noopener noreferrer">
            Abrir fonte oficial em outra aba
          </a>
        )}
        {raw.map((r) => (
          <details key={r.id}>
            <summary>Coletado em {r.fetchedAt.toISOString()}</summary>
            <pre>{JSON.stringify(r.rawData, null, 2)}</pre>
          </details>
        ))}
      </section>
      <section className="panel spaced">
        <h2>Histórico</h2>
        {c.changes.map((change) => (
          <details key={change.id}>
            <summary>
              {change.changeType} · {change.createdAt.toISOString()}
            </summary>
            <p>{change.reason}</p>
            <p>
              Autor {change.changedByUserId || "Sistema"} · {change.origin}
            </p>
            <pre>
              {JSON.stringify(
                { antes: change.beforeData, depois: change.afterData },
                null,
                2,
              )}
            </pre>
          </details>
        ))}
      </section>
    </>
  );
}
