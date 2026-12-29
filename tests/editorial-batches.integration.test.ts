import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { database } from "../src/lib/database";
import { cancelBatch, confirmBatch, getBatch, listBatchCourses, previewBatch } from "../src/modules/editorial/batches";
import { batchFunctionDurationSeconds, batchSegmentSize, runBatchSegment } from "../src/modules/editorial/batch-worker";
import { transition } from "../src/modules/editorial/service";

test("lotes editoriais preservam o escopo, retomam sem repetir efeitos e restauram versões compatíveis", async (t) => {
  assert.equal(process.env.APP_ENV, "test");
  assert.ok(new URL(process.env.DATABASE_URL!).pathname.endsWith("_test"));
  const db = database();
  const key = randomUUID();
  const actor = await db.administrativeUser.create({
    data: { name: "Curadoria de teste", email: key + "@example.test", passwordHash: "não utilizado", role: "EDITOR" },
  });
  const other = await db.administrativeUser.create({
    data: { name: "Outra curadoria", email: "other-" + key + "@example.test", passwordHash: "não utilizado", role: "EDITOR" },
  });
  const institution = await db.institution.create({
    data: { name: "Instituição sintética", slug: key, acronym: "SINT", publicSphere: "FEDERAL" },
  });
  const source = await db.source.create({
    data: { name: "Fonte sintética", key, platformName: "Plataforma " + key, type: "MANUAL" },
  });
  const scope = { kind: "OFFERER", value: institution.id };
  const data = (id: string) => ({
    id: key + "-" + id,
    slug: key + "-" + id,
    externalId: id,
    title: "Oferta " + id,
    sourceId: source.id,
    institutionId: institution.id,
    offeringInstitutionId: institution.id,
    knowledgeArea: "Administração",
    contentHash: "sintético-" + id,
    modality: "ONLINE" as const,
    free: true,
    admissionMethod: "NONE" as const,
    admissionAssessment: false,
    certificate: true,
    certificateFree: true,
    officialUrl: "https://example.test/" + id,
    verifiedAt: new Date(Date.now() - 60_000),
    evidenceExcerpt: "Fonte sintética para o teste da fila.",
    editorialStatus: "IN_REVIEW" as const,
  });
  const confirm = (batchId: string) => confirmBatch(actor.id, { batchId, confirmed: true, reason: "Decisão de teste." });
  const preview = (action: "APPROVE" | "PUBLISH", courseIds?: string[]) =>
    previewBatch(actor.id, { action, selection: { scope, ...(courseIds && { courseIds }) } });

  try {
    await t.test("mais de mil itens, lease expirado e confirmações repetidas", async (measurement) => {
      const segments: { event: string; durationMs: number; processed: number; succeeded: number; outcome: string }[] = [];
      measurement.mock.method(console, "log", (line: string) => {
        const event = JSON.parse(line);
        if (event.event === "editorial_batch_segment") segments.push(event);
      });
      const total = 1051;
      await db.course.createMany({ data: Array.from({ length: total }, (_, i) => data("volume-" + i)) });
      const batch = await preview("APPROVE");
      assert.equal(batch.total, total);
      assert.equal(batch.items.length, 50);
      assert.equal((await getBatch(actor.id, batch.id, 2)).items.length, 50);
      await assert.rejects(getBatch(other.id, batch.id), /não encontrado/);
      await assert.rejects(confirmBatch(other.id, { batchId: batch.id, confirmed: true, reason: "Outro editor" }), /não encontrado/);
      const arrivals = await Promise.all([confirm(batch.id), confirm(batch.id)]);
      assert.equal(arrivals[0].id, arrivals[1].id);
      const [first, second] = await Promise.all([runBatchSegment(), runBatchSegment()]);
      assert.equal(first.processed + second.processed, batchSegmentSize);
      await db.editorialBatch.update({
        where: { id: batch.id },
        data: { status: "RUNNING", leaseToken: "executor-interrompido", leaseUntil: new Date(Date.now() - 1000) },
      });
      const started = Date.now();
      let next = await runBatchSegment();
      while (next.batchId) next = await runBatchSegment();
      t.diagnostic(`${total} cursos em segmentos de até ${batchSegmentSize}. Retomada e conclusão em ${Date.now() - started} ms.`);
      const report = await getBatch(actor.id, batch.id);
      assert.equal(report.status, "SUCCEEDED");
      assert.equal(report.counts.SUCCEEDED, total);
      assert.equal(await db.editorialBatchItem.count({ where: { batchId: batch.id, attempts: 1, resultVersion: 2 } }), total);
      assert.equal(await db.courseChange.count({ where: { changedByUserId: actor.id, changeType: "approve" } }), total);
      assert.equal(await db.auditEvent.count({ where: { entityId: batch.id, action: "EDITORIAL_BATCH_CONFIRMED" } }), 1);
      assert.ok(segments.every(({ durationMs, processed }) => durationMs < batchFunctionDurationSeconds * 1000 && processed <= batchSegmentSize));
      assert.equal(segments.reduce((total, segment) => total + segment.succeeded, 0), total);
      assert.ok(segments.some(({ outcome }) => outcome === "complete"));
      measurement.diagnostic(`Maior duração de segmento observada: ${Math.max(...segments.map(({ durationMs }) => durationMs))} ms.`);
    });

    await t.test("seleção congelada, conflito de versão e resultado parcial", async () => {
      const selected = await db.course.createManyAndReturn({
        data: [data("fresh-a"), data("fresh-b"), { ...data("fresh-blocked"), certificateFree: false }],
      });
      const batch = await preview("APPROVE", selected.map(({ id }) => id));
      assert.equal(batch.total, 3);
      assert.equal(batch.counts.BLOCKED, 1);
      const late = await db.course.create({ data: data("fresh-late") });
      await transition(actor.id, selected[1].id, 1, "edit", { summary: "Revisado após a prévia." }, "Teste de conflito");
      const stale = await getBatch(actor.id, batch.id);
      assert.equal(stale.items.find(({ courseId }) => courseId === selected[1].id)?.comparison?.state, "STALE");
      assert.equal(stale.counts.PENDING, 2);
      await confirm(batch.id);
      assert.equal((await runBatchSegment()).processed, 2);
      const result = await getBatch(actor.id, batch.id);
      assert.equal(result.status, "PARTIAL");
      assert.equal(result.counts.SUCCEEDED, 1);
      assert.equal(result.counts.CONFLICT, 1);
      assert.equal(result.counts.BLOCKED, 1);
      assert.equal((await db.course.findUniqueOrThrow({ where: { id: late.id } })).version, 1);
    });

    await t.test("publicação e reversão restauram o snapshot anterior com proteção de versão", async () => {
      const one = await db.course.create({ data: data("undo-one") });
      const two = await db.course.create({ data: { ...data("undo-two"), editorialStatus: "APPROVED" } });
      await transition(actor.id, one.id, 1, "approve", {}, "Aprovação inicial.");
      await transition(actor.id, one.id, 2, "publish", {}, "Primeira publicação.");
      const before = await db.course.findUniqueOrThrow({ where: { id: one.id } });
      await transition(actor.id, one.id, 3, "edit", { summary: "Texto novo." }, "Nova revisão.");
      await transition(actor.id, one.id, 4, "approve", {}, "Aprovação da nova versão.");
      const batch = await preview("PUBLISH", [one.id, two.id]);
      assert.deepEqual(batch.items.find(({ courseId }) => courseId === one.id)?.comparison, {
        state: "COMPARED",
        differences: [{ label: "Resumo", published: "", draft: "Texto novo." }],
      });
      await confirm(batch.id);
      await runBatchSegment();
      assert.equal((await getBatch(actor.id, batch.id)).counts.SUCCEEDED, 2);
      await transition(actor.id, two.id, 2, "edit", { summary: "Alteração posterior." }, "Preservar a versão nova.");
      const reverse = await previewBatch(actor.id, { action: "REVERT", originalBatchId: batch.id });
      assert.equal(reverse.counts.BLOCKED, 1);
      await confirm(reverse.id);
      await runBatchSegment();
      const undone = await db.course.findUniqueOrThrow({ where: { id: one.id } });
      assert.equal(undone.editorialStatus, "APPROVED");
      assert.deepEqual(undone.publishedData, before.publishedData);
      assert.deepEqual(undone.publishedAt, before.publishedAt);
      assert.equal(undone.version, 7);
      assert.equal((await getBatch(actor.id, reverse.id)).status, "PARTIAL");
      assert.equal((await db.course.findUniqueOrThrow({ where: { id: two.id } })).version, 3);
    });

    await t.test("cancelamento mantém itens já gravados e perda de papel interrompe execução", async () => {
      const selected = await db.course.createManyAndReturn({ data: Array.from({ length: 26 }, (_, i) => data("cancel-" + i)) });
      const batch = await preview("APPROVE", selected.map(({ id }) => id));
      await confirm(batch.id);
      assert.equal((await runBatchSegment()).processed, 25);
      await cancelBatch(actor.id, batch.id, { reason: "Cancelar um item pendente." });
      const result = await getBatch(actor.id, batch.id);
      assert.equal(result.status, "CANCELLED");
      assert.equal(result.counts.SUCCEEDED, 25);
      assert.equal(result.counts.CANCELLED, 1);
      assert.equal((await runBatchSegment()).batchId, null);

      const candidate = await db.course.create({ data: data("revoked") });
      const revoked = await preview("APPROVE", [candidate.id]);
      await confirm(revoked.id);
      await db.administrativeUser.update({ where: { id: actor.id }, data: { role: "OPERATOR" } });
      try {
        assert.equal((await runBatchSegment()).processed, 0);
        await assert.rejects(getBatch(actor.id, revoked.id), /ativo/);
        assert.equal((await db.editorialBatch.findUniqueOrThrow({ where: { id: revoked.id } })).status, "CANCELLED");
        assert.equal((await db.course.findUniqueOrThrow({ where: { id: candidate.id } })).version, 1);
      } finally {
        await db.administrativeUser.update({ where: { id: actor.id }, data: { role: "EDITOR" } });
      }
    });

    await t.test("leituras do lote não falham quando o login atualiza o editor ao mesmo tempo", async () => {
      const course = await db.course.create({ data: data("login-simultaneo") });
      const batch = await preview("APPROVE", [course.id]);
      const reads = {
        relatorio: () => getBatch(actor.id, batch.id),
        busca: () => listBatchCourses(actor.id, { scope }, 1),
        previa: () => preview("APPROVE", [course.id]),
      };
      for (const [name, read] of Object.entries(reads)) {
        let result: Promise<string> | undefined;
        await db.$transaction(async (tx) => {
          // Como no login: a linha do editor fica bloqueada até o commit.
          await tx.administrativeUser.update({ where: { id: actor.id }, data: { lastLoginAt: new Date() } });
          result = read().then(() => "ok", (error: Error) => error.message);
          await new Promise((resolve) => setTimeout(resolve, 500));
        });
        assert.equal(await result, "ok", name);
      }
    });

    await t.test("executor direcionado processa somente o lote solicitado", async () => {
      const first = await db.course.create({ data: data("first-queued") });
      const second = await db.course.create({ data: data("second-queued") });
      const ahead = await preview("APPROVE", [first.id]);
      const target = await preview("APPROVE", [second.id]);
      await confirm(ahead.id);
      await confirm(target.id);
      await db.editorialBatch.update({ where: { id: ahead.id }, data: { availableAt: new Date(0) } });
      assert.deepEqual(await runBatchSegment(target.id), { batchId: target.id, processed: 1 });
      assert.equal((await getBatch(actor.id, target.id)).status, "SUCCEEDED");
      assert.deepEqual(await runBatchSegment(target.id), { batchId: null, processed: 0 });
      assert.equal((await getBatch(actor.id, ahead.id)).status, "QUEUED");
      assert.equal((await db.course.findUniqueOrThrow({ where: { id: first.id } })).version, 1);
      assert.deepEqual(await runBatchSegment(), { batchId: ahead.id, processed: 1 });
    });

    await t.test("falha transitória não grava a decisão e a nova tentativa conclui uma vez", async (measurement) => {
      const segments: { retried: number; failed: number }[] = [];
      measurement.mock.method(console, "log", (line: string) => {
        const event = JSON.parse(line);
        if (event.event === "editorial_batch_segment") segments.push(event);
      });
      const course = await db.course.create({ data: data("batch-retry-only") });
      const batch = await preview("APPROVE", [course.id]);
      await confirm(batch.id);
      await db.$executeRaw`ALTER TABLE "Course" ADD CONSTRAINT "test_batch_retry"
        CHECK ("externalId" <> 'batch-retry-only' OR "editorialStatus" <> 'APPROVED')`;
      try {
        await runBatchSegment();
        const report = await getBatch(actor.id, batch.id);
        assert.equal(report.status, "QUEUED");
        assert.equal(report.items[0].attempts, 1);
        assert.equal(report.items[0].status, "PENDING");
        assert.equal(await db.courseChange.count({ where: { courseId: course.id } }), 0);
      } finally {
        await db.$executeRaw`ALTER TABLE "Course" DROP CONSTRAINT "test_batch_retry"`;
      }
      await db.$transaction([
        db.editorialBatch.update({ where: { id: batch.id }, data: { availableAt: new Date(0) } }),
        db.editorialBatchItem.updateMany({ where: { batchId: batch.id }, data: { availableAt: new Date(0) } }),
      ]);
      await runBatchSegment();
      const report = await getBatch(actor.id, batch.id);
      assert.equal(report.status, "SUCCEEDED");
      assert.equal(segments[0].retried, 1);
      assert.equal(segments[0].failed, 0);
      assert.equal(report.items[0].attempts, 2);
      assert.equal(await db.courseChange.count({ where: { courseId: course.id } }), 1);
    });
  } finally {
    const owned = await db.editorialBatch.findMany({ where: { requestedById: actor.id }, select: { id: true } });
    await db.auditEvent.deleteMany({
      where: {
        OR: [
          { actorUserId: actor.id },
          { entityType: "EditorialBatch", entityId: { in: owned.map(({ id }) => id) } },
        ],
      },
    });
    await db.editorialBatch.deleteMany({ where: { requestedById: actor.id, originalBatchId: { not: null } } });
    await db.editorialBatch.deleteMany({ where: { requestedById: actor.id } });
    await db.courseChange.deleteMany({ where: { course: { sourceId: source.id } } });
    await db.course.deleteMany({ where: { sourceId: source.id } });
    await db.source.delete({ where: { id: source.id } });
    await db.institution.delete({ where: { id: institution.id } });
    await db.administrativeUser.deleteMany({ where: { id: { in: [actor.id, other.id] } } });
    await db.$disconnect();
  }
});
