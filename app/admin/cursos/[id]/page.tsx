import { comparePublication, detailPublicationFields, formatComparisonValue } from "../../../../src/modules/editorial/comparison";
import {
  admissionMethodLabels, editorialStatusLabels, formatDateTime, registrationStatusLabels, toBrasiliaInput,
} from "../../../../src/modules/editorial/labels";
import { requireAdmin } from "../../../../src/modules/authentication/context";
import { editorialDetail, nextInQueue } from "../../../../src/modules/editorial/queries";
import { isCurrentAutomaticChange } from "../../../../src/modules/editorial/service";
import { publicationIssues } from "../../../../src/modules/courses/rules";
import { ActionForm } from "../../components";
import { evidenceFields, languageLabels, readReviewEvidence } from "../../../../src/modules/editorial/evidence";
const labels: Record<string, string> = {
  review: "Enviar para aprovação",
  discard: "Descartar rascunho e manter publicação",
  approve: "Aprovar",
  publish: "Publicar",
  archive: "Arquivar",
  reject: "Rejeitar",
  outdated: "Marcar desatualizado",
};
const historyLabels: Record<string, string> = {
  ...labels,
  "close-registration": "Inscrições encerradas",
  edit: "Rascunho editado",
  CREATED: "Rascunho cadastrado",
  CRITICAL: "Alteração essencial na fonte",
  NON_CRITICAL: "Alteração complementar na fonte",
  COURSE_CLOSED: "Inscrições encerradas na fonte",
  COURSE_REOPENED: "Inscrições reabertas na fonte",
  "batch-revert": "Decisão revertida",
  "resume-automatic": "Publicação automática retomada",
  "revert-automatic": "Alteração automática revertida",
  AUTO_PUBLISHED: "Publicado automaticamente",
  AUTO_BLOCKED: "Publicação automática bloqueada",
  AUTO_UPDATED: "Dados da coleta atualizados",
  AUTO_WITHDRAWN: "Retirada confirmada pela fonte",
};
const historyOrigins: Record<string, string> = { EDITORIAL: "Revisão editorial", IMPORT: "Importação" };

export default async function Course({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, csrf } = await requireAdmin();
  const { course: c, raw, institutions } = await editorialDetail((await params).id);
  const evidence = readReviewEvidence(c.reviewEvidence);
  const pending = publicationIssues(c, { requireApproval: false });
  const fields = (
    <>
      <input type="hidden" name="csrf" value={csrf} />
      <input type="hidden" name="courseId" value={c.id} />
      <input type="hidden" name="version" value={c.version} />
    </>
  );
  const differences = comparePublication(c, detailPublicationFields);
  const next = await nextInQueue(c);
  const nextHref = next ? `/admin/cursos/${next}/?anterior=${encodeURIComponent(c.id)}` : undefined;
  const { anterior } = await searchParams;
  return (
    <>
      <p>
        <a href="/admin/cursos/">Cursos</a> / Revisão
      </p>
      {typeof anterior === "string" && (
        <p role="status">Alteração registrada no curso anterior. <a href={`/admin/cursos/${encodeURIComponent(anterior)}/`}>Voltar a ele</a></p>
      )}
      <h1>{c.title}</h1>
      <p>
        {editorialStatusLabels[c.editorialStatus]} · versão {c.version}
        {c.demo ? " · Dados demonstrativos" : ""}
      </p>
      <p><a href={`/admin/relatos/?curso=${encodeURIComponent(c.id)}`}>Ver relatos deste curso</a></p>
      <section className="panel">
        <h2>Editar rascunho</h2>
        <p>
          Você pode salvar a revisão parcial e completar os dados pendentes
          depois.
        </p>
        <ActionForm action="/api/admin/course/" nextHref={nextHref}>
          {fields}
          <input type="hidden" name="action" value="edit" />
          <label>
            Instituição ofertante
            <select name="offeringInstitutionId" defaultValue={c.offeringInstitutionId || ""}>
              <option value="">A confirmar</option>
              {institutions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>
            Instituição certificadora
            <select name="certifyingInstitutionId" defaultValue={c.certifyingInstitutionId || ""}>
              <option value="">A confirmar</option>
              {institutions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>
            Idioma
            <select name="languageCode" defaultValue={c.languageCode || ""}>
              <option value="">A confirmar</option>
              {Object.entries(languageLabels).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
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
              {Object.entries(admissionMethodLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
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
              {Object.entries(registrationStatusLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </label>
          <label>
            Inscrições até (horário de Brasília)
            <input
              type="datetime-local"
              name="registrationEnd"
              defaultValue={c.registrationEnd ? toBrasiliaInput(c.registrationEnd) : ""}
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
            Evidência da oferta
            <textarea
              name="evidenceExcerpt"
              defaultValue={c.evidenceExcerpt || ""}
              maxLength={1500}
            />
          </label>
          <p>Registre o que a fonte confirma sobre gratuidade, ingresso, certificado e custo da emissão.</p>
          <label>
            Localização da evidência
            <input
              name="evidenceLocation"
              defaultValue={c.evidenceLocation || ""}
              maxLength={500}
            />
          </label>
          <label>
            Verificado em (horário de Brasília)
            <input
              name="verifiedAt"
              type="datetime-local"
              defaultValue={c.verifiedAt ? toBrasiliaInput(c.verifiedAt) : ""}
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
          <label>
            Emissão do certificado
            <select name="certificateFree" defaultValue={String(c.certificateFree)}>
              <option value="true">Gratuita</option>
              <option value="false">Paga</option>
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
              {label} (horário de Brasília)
              <input
                name={name}
                type="datetime-local"
                defaultValue={c[name] ? toBrasiliaInput(c[name]) : ""}
              />
            </label>
          ))}
          <label>
            Justificativa
            <input name="reason" required maxLength={500} />
          </label>
          <button className="btn">Salvar rascunho</button>
          {nextHref && <button className="outline" data-next="">Salvar e abrir o próximo</button>}
        </ActionForm>
      </section>
      <section className="panel spaced">
        <h2>Decisão editorial</h2>
        {c.missedCompleteCollections >= 2 && (
          <p>Oferta ausente nas últimas {c.missedCompleteCollections} coletas completas consideradas.</p>
        )}
        {c.automaticPublicationPaused && (
          <p>A publicação automática deste curso está pausada.</p>
        )}
        <section aria-labelledby="publication-check">
          <h3 id="publication-check">Conferência para publicação</h3>
          {pending.length ? (
            <>
              <p>Complete o rascunho antes de aprovar.</p>
              <ul>
                {pending.map(({ field, message }) => (
                  <li key={field}>{message}</li>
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
        <ActionForm action="/api/admin/course/" nextHref={nextHref} waitForHydration>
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
              {user.role === "ADMIN" && isCurrentAutomaticChange(c.changes[0], c.version) && (
                <option value="revert-automatic">Reverter alteração automática no catálogo</option>
              )}
              {user.role === "ADMIN" && c.automaticPublicationPaused && (
                <option value="resume-automatic">Retomar publicação automática na próxima coleta</option>
              )}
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
          {nextHref && <button className="outline" data-next="">Registrar e abrir o próximo</button>}
        </ActionForm>
      </section>
      <section className="panel spaced" aria-labelledby="publication-comparison">
        <h2 id="publication-comparison">Comparação com a publicação</h2>
        {differences === null ? <p>O curso ainda não tem uma versão publicada para comparar.</p>
          : differences.length ? <>
            {c.archivedAt && <p>Comparação com a última versão, hoje arquivada.</p>}
            <ul className="publication-differences" role="list">
              {differences.map(({ key, label, published, draft }) => (
                <li key={key}>
                  <h3>{label}</h3>
                  <dl>
                    <div><dt>Última publicação</dt><dd>{formatComparisonValue(key, published)}</dd></div>
                    <div><dt>Rascunho</dt><dd>{formatComparisonValue(key, draft)}</dd></div>
                  </dl>
                </li>
              ))}
            </ul>
          </> : <p>O rascunho coincide com a última publicação nos campos comparados.</p>}
      </section>
      <section className="panel spaced">
        <h2>Fonte e conteúdo original</h2>
        <p>{c.source.name}</p>
        <dl>
          <dt>Plataforma</dt><dd>{c.source.platformName ?? "A confirmar"}</dd>
          <dt>Instituição no catálogo</dt><dd>{c.institution.name}</dd>
          <dt>Instituição ofertante</dt><dd>{c.offeringInstitution?.name ?? "A confirmar"}</dd>
          <dt>Instituição certificadora</dt><dd>{c.certifyingInstitution?.name ?? "A confirmar"}</dd>
        </dl>
        {evidence.length > 0 && (
          <section aria-labelledby="review-evidence">
            <h3 id="review-evidence">Evidências por atributo</h3>
            <ul>
              {evidence.map(({ fields, url, excerpt, checkedOn }, index) => (
                <li key={index}>
                  <p><strong>{fields.map((field) => evidenceFields[field]).join(", ")}</strong></p>
                  <p>{excerpt}</p>
                  <p><a href={url} target="_blank" rel="noopener noreferrer">Consultar fonte da evidência</a> · <time dateTime={checkedOn}>{checkedOn.split("-").reverse().join("/")}</time></p>
                </li>
              ))}
            </ul>
          </section>
        )}
        {c.officialUrl?.startsWith("https://") && (
          <a href={c.officialUrl} target="_blank" rel="noopener noreferrer">
            Abrir fonte oficial em outra aba
          </a>
        )}
        {raw.map((r) => (
          <details key={r.id}>
            <summary>Coletado em {formatDateTime(r.fetchedAt)}</summary>
            <pre>{JSON.stringify(r.rawData, null, 2)}</pre>
          </details>
        ))}
      </section>
      <section className="panel spaced">
        <h2>Histórico</h2>
        {c.changes.map((change) => (
          <details key={change.id}>
            <summary>
              {historyLabels[change.changeType] ?? "Atualização"} · {formatDateTime(change.createdAt)}
            </summary>
            <p>{change.reason}</p>
            <p>
              Autor {change.changedByUserId || "Sistema"} · {historyOrigins[change.origin] ?? "Sistema"}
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
