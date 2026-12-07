import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { database } from "../src/lib/database";
import { publishedDetail } from "../src/modules/courses/service";
import { transition } from "../src/modules/editorial/service";
import { reportDetail, reportFilters, reportQueue } from "../src/modules/reports/queue";
import { redactReport, resolveReport } from "../src/modules/reports/service";

test("fila prioriza pendências e registra decisões do relato e do catálogo de forma atômica", async () => {
  if (process.env.APP_ENV !== "test") throw Error("Banco isolado obrigatório.");
  const db = database();
  const key = "triagem-" + randomUUID();
  try {
    const source = await db.source.findUniqueOrThrow({ where: { key: "fixture-ifrs" } });
    const admin = await db.administrativeUser.create({
      data: { name: "Equipe de triagem", email: key + "@example.test", passwordHash: "disabled", role: "ADMIN" },
    });
    const operator = await db.administrativeUser.create({
      data: { name: "Operador", email: "op-" + key + "@example.test", passwordHash: "disabled", role: "OPERATOR" },
    });
    const officialUrl = "https://example.test/cursos/" + key;
    const course = await db.course.create({ data: {
      sourceId: source.id, institutionId: source.institutionId!, externalId: key,
      slug: key, title: "Oferta publicada " + key, knowledgeArea: "Tecnologia", demo: true,
      contentHash: key, officialUrl, evidenceLocation: officialUrl, evidenceExcerpt: "Evidência original",
      verifiedAt: new Date("2026-10-01T12:00:00Z"), free: true, modality: "ONLINE",
      admissionMethod: "NONE", admissionAssessment: false, registrationStatus: "CONTINUOUS",
      continuousEnrollment: true, editorialStatus: "IN_REVIEW",
    } });
    const approved = await transition(admin.id, course.id, course.version, "approve", {}, "Oferta de teste");
    const published = await transition(admin.id, course.id, approved.version, "publish", {}, "Oferta de teste");
    const draft = await transition(admin.id, course.id, published.version, "edit",
      { title: "Rascunho ainda em revisão " + key }, "Edição posterior à publicação");
    const reports = await db.userReport.createManyAndReturn({ data: [
      { courseId: course.id, category: "COURSE_EXPIRED", status: "NEW", createdAt: new Date("2026-12-01T03:00:00Z") },
      { courseId: course.id, category: "INVALID_COURSE", status: "IN_REVIEW", createdAt: new Date("2026-12-01T03:00:01Z") },
      { courseId: course.id, category: "CONTRADICTION", status: "RESOLVED", createdAt: new Date("2026-12-01T02:59:59Z") },
      ...Array.from({ length: 29 }, (_, i) => ({
        courseId: course.id, category: "OTHER", status: "NEW", createdAt: new Date(Date.UTC(2026, 11, 2, 4, i)),
      })),
    ] });
    const expired = reports.find(({ category }) => category === "COURSE_EXPIRED")!;
    const invalid = reports.find(({ category }) => category === "INVALID_COURSE")!;
    const dismissed = reports.find(({ category }) => category === "OTHER")!;
    const queue = await reportQueue(reportFilters({ curso: key, fonte: source.id }));
    assert.deepEqual(queue.counts, { NEW: 30, IN_REVIEW: 1, RESOLVED: 1, DISMISSED: 0 });
    assert.equal(queue.total, 32);
    assert.equal(queue.rows[0].id, expired.id);
    assert.equal(queue.rows.length, 30);
    const next = await reportQueue(reportFilters({ curso: key, p: "2" }));
    assert.deepEqual(next.rows.map(({ status }) => status), ["NEW", "RESOLVED"]);
    const day = await reportQueue(reportFilters({ curso: course.id, inicio: "2026-12-01", fim: "2026-12-01" }));
    assert.deepEqual(day.rows.map(({ id }) => id), [expired.id, invalid.id]);
    assert.equal((await reportQueue(reportFilters({
      curso: course.id, categoria: "COURSE_EXPIRED", status: "NEW", referencia: expired.id,
    }))).total, 1);
    assert.equal(reportFilters({ inicio: "2026-12-02", fim: "2026-12-01" }).valid, false);

    const expire = {
      id: expired.id, version: expired.version, courseVersion: draft.version,
      status: "EXPIRE_COURSE", note: "A fonte confirmou o encerramento.",
    };
    await assert.rejects(resolveReport(operator.id, expire), /Somente editores/);
    assert.equal((await reportDetail(expired.id))?.report.status, "NEW");
    await resolveReport(admin.id, expire);
    assert.equal((await publishedDetail(key))?.status, "Encerrado");
    assert.equal((await publishedDetail(key))?.title, course.title, "encerrar inscrições preserva o conteúdo publicado");
    const closedCourse = await db.course.findUniqueOrThrow({ where: { id: course.id } });
    assert.equal(closedCourse.automaticPublicationPaused, true);
    assert.equal(closedCourse.title, "Rascunho ainda em revisão " + key);
    await assert.rejects(resolveReport(admin.id, expire), /O relato mudou/);
    const history = await reportDetail(expired.id);
    assert.equal(history?.report.status, "RESOLVED");
    assert.equal(history?.actors.get(admin.id), admin.name);
    assert.deepEqual(history?.events[0].metadata, {
      after: "RESOLVED", before: "NEW", courseAction: "EXPIRE_COURSE", courseId: course.id,
    });
    assert.equal(await db.courseChange.count({ where: {
      courseId: course.id, changeType: "close-registration",
    } }), 1);

    await resolveReport(operator.id, {
      id: dismissed.id, status: "DISMISSED", version: dismissed.version, note: "O relato não procede.",
    });
    assert.equal((await reportDetail(dismissed.id))?.report.status, "DISMISSED");
    const withdrawal = {
      id: invalid.id, version: invalid.version, courseVersion: draft.version,
      status: "WITHDRAW_COURSE", note: "Retirada por invalidade confirmada.",
    };
    await assert.rejects(resolveReport(admin.id, withdrawal), /O curso mudou/);
    assert.equal((await reportDetail(invalid.id))?.report.status, "IN_REVIEW");
    assert.equal((await reportDetail(invalid.id))?.events.length, 0);
    await resolveReport(admin.id, { ...withdrawal, courseVersion: closedCourse.version });
    assert.equal(await publishedDetail(key), null);
    assert.equal((await reportDetail(invalid.id))?.report.status, "RESOLVED");
    await redactReport(admin.id, invalid.id, invalid.version + 1);
    const redacted = await reportDetail(invalid.id);
    assert.equal(redacted?.report.resolutionNote, null);
    assert.ok(redacted?.events.some(({ action }) => action === "REPORT_TEXT_REDACTED"));
    assert.doesNotMatch(JSON.stringify(redacted?.events), /Retirada por invalidade/);
  } finally {
    await db.$disconnect();
  }
});
