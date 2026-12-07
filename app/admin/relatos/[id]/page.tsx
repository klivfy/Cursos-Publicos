import { notFound } from "next/navigation";
import { reportCategories } from "../../../../public/js/report-categories";
import { requireAdmin } from "../../../../src/modules/authentication/context";
import { readPublishedSnapshot } from "../../../../src/modules/courses/presentation";
import { validOfficialUrl } from "../../../../src/modules/courses/rules";
import { formatDateTime, label, reportStatusLabels } from "../../../../src/modules/editorial/labels";
import { adminHref } from "../../../../src/modules/editorial/scope";
import { reportDetail } from "../../../../src/modules/reports/queue";
import { reportCourseActions } from "../../../../src/modules/reports/service";
import { ActionForm } from "../../components";

export default async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { csrf, user } = await requireAdmin();
  const { id } = await params;
  const data = await reportDetail(id);
  if (!data) notFound();
  const { report, events, actors } = data;
  const course = report.course;
  const snapshot = course.archivedAt ? null : readPublishedSnapshot(course.publishedData);
  const evidence = (snapshot?.evidenceLocation ?? course.evidenceLocation) ?? course.source.baseUrl;
  const official = (snapshot?.officialUrl ?? course.officialUrl) ?? course.source.baseUrl;
  const excerpt = snapshot?.evidenceExcerpt ?? course.evidenceExcerpt;
  const verified = snapshot?.verifiedAt ?? course.verifiedAt;
  const fields = <>
    <input type="hidden" name="csrf" value={csrf} />
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="version" value={report.version} />
    <input type="hidden" name="courseVersion" value={course.version} />
  </>;
  const resolution = report.redactedAt
    ? <input type="hidden" name="note" value="" />
    : <label className="full">Justificativa da decisão
        <textarea required name="note" maxLength={2000} />
      </label>;
  const defaultStatus = report.status === "RESOLVED" || report.status === "DISMISSED" ? report.status : "IN_REVIEW";
  return (
    <>
      <p><a href={adminHref("/admin/relatos/", { curso: course.id })}>Ver relatos deste curso</a> · <a href="/admin/relatos/">Todos os relatos</a></p>
      <h1>{label(reportCategories, report.category)}</h1>
      <p>{label(reportStatusLabels, report.status)} · Recebido em {formatDateTime(report.createdAt)} · Referência {id}</p>
      <p className="report-text">{report.redactedAt ? "Texto removido por privacidade." : report.message || "Sem mensagem adicional."}</p>

      <section className="panel spaced">
        <h2>{course.title}</h2>
        <p>{course.institution.name} · {course.source.name} · {snapshot ? "Publicado no catálogo" : "Fora do catálogo"}</p>
        <div className="controls">
          <a href={`/admin/cursos/${course.id}/`}>Revisar ou corrigir o curso</a>
          {snapshot && <a href={`/cursos/${course.slug}/`}>Ver ficha pública</a>}
          {validOfficialUrl(official) && official && <a href={official} target="_blank" rel="noopener noreferrer">Página oficial</a>}
        </div>
        <h3>Evidência da fonte</h3>
        {excerpt ? <blockquote className="report-text">{excerpt}</blockquote> : <p>Sem trecho de evidência registrado.</p>}
        {evidence && (validOfficialUrl(evidence)
          ? <p><a href={evidence} target="_blank" rel="noopener noreferrer">Consultar evidência</a></p>
          : <p className="report-text">{evidence}</p>)}
        {verified && <p>Verificada em {formatDateTime(new Date(verified))}</p>}
      </section>

      <section className="panel spaced">
        <h2>Tratar relato</h2>
        {report.redactedAt && <p>O relato passou por uma remoção de texto por privacidade. Só a decisão será registrada.</p>}
        <ActionForm action="/api/admin/report/" waitForHydration>
          {fields}
          <label>Situação
            <select name="status" defaultValue={defaultStatus}>
              {["IN_REVIEW", "RESOLVED", "DISMISSED"].map((status) =>
                <option key={status} value={status}>{reportStatusLabels[status]}</option>
              )}
            </select>
          </label>
          {resolution}
          <button className="btn">Registrar decisão</button>
        </ActionForm>
        {snapshot && user.role !== "OPERATOR" && (
          <details>
            <summary>Encerrar inscrições ou retirar o curso</summary>
            <ActionForm action="/api/admin/report/" waitForHydration>
              {fields}
              <label>Ação no catálogo
                <select name="status">
                  {Object.entries(reportCourseActions).map(([value, description]) =>
                    <option key={value} value={value}>{description}</option>)}
                </select>
              </label>
              {resolution}
              <label className="check full">
                <input type="checkbox" name="confirmed" value="true" required />
                Confirmo a alteração no catálogo e a resolução do relato.
              </label>
              <button className="btn">Aplicar ao curso</button>
            </ActionForm>
          </details>
        )}
        {user.role === "ADMIN" && !report.redactedAt && (report.message || report.resolutionNote) && (
          <details>
            <summary>Remover texto por privacidade</summary>
            <ActionForm action="/api/admin/report/redact/" waitForHydration>
              <input type="hidden" name="csrf" value={csrf} />
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="version" value={report.version} />
              <label className="check full">
                <input type="checkbox" name="confirmed" value="true" required />
                Confirmo a remoção da mensagem e da resolução.
              </label>
              <button className="outline">Remover texto</button>
            </ActionForm>
          </details>
        )}
      </section>

      <section className="panel spaced">
        <h2>Histórico do relato</h2>
        {report.reviewedAt && <p>Última decisão em {formatDateTime(report.reviewedAt)}{report.reviewedByUserId && actors.has(report.reviewedByUserId) ? ` por ${actors.get(report.reviewedByUserId)}` : ""}.</p>}
        {report.resolutionNote && <p className="report-text">{report.resolutionNote}</p>}
        {events.length > 0 && (
          <ul>{events.map((event) => {
            const meta = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata) ? event.metadata : {};
            const action = typeof meta.courseAction === "string" && Object.hasOwn(reportCourseActions, meta.courseAction)
              ? reportCourseActions[meta.courseAction as keyof typeof reportCourseActions] : undefined;
            const decision = typeof meta.before === "string" && typeof meta.after === "string"
              ? `${label(reportStatusLabels, meta.before)} → ${label(reportStatusLabels, meta.after)}`
              : "Decisão registrada";
            return <li key={event.id}>
              {formatDateTime(event.createdAt)} · {actors.get(event.actorUserId ?? "") || "Equipe editorial"} ·{" "}
              {event.action === "REPORT_TEXT_REDACTED" ? "Texto removido por privacidade" : decision}
              {action && ` · ${action}`}
            </li>;
          })}</ul>
        )}
        <p>{formatDateTime(report.createdAt)} · Relato recebido</p>
      </section>
    </>
  );
}
