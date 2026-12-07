import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { validateNormalized, type CourseSourceConnector, type NormalizedCourse } from "../src/connectors/core";
import { FixtureConnector } from "../src/connectors/fixtures/connector";
import { database } from "../src/lib/database";
import { publishedDetail } from "../src/modules/courses/service";
import { transition } from "../src/modules/editorial/service";
import { importSource } from "../src/modules/imports/service";

test("publicação automática mantém a identidade, a evidência e a decisão administrativa", async () => {
  if (process.env.APP_ENV !== "test") throw Error("Banco isolado obrigatório.");
  const db = database();
  const key = "auto-" + randomUUID();
  const institution = await db.institution.findFirstOrThrow({ where: { acronym: "IFRS" } });
  const admin = await db.administrativeUser.create({
    data: { email: key + "@example.test", name: "Admin", passwordHash: "disabled", role: "ADMIN" },
  });
  const source = (suffix: string) => db.source.create({
    data: {
      key: key + suffix, name: key + suffix, type: "API", institutionId: institution.id,
      active: true, publicAccessConfirmed: true, collectionAllowed: true,
    },
  });
  try {
    const primary = await source("-primary");
    const secondary = await source("-secondary");
    const url = "https://example.test/cursos/" + key;
    const slug = key + "-curso";
    const initial: NormalizedCourse = {
      sourceId: primary.id, institutionId: institution.id, externalId: "123", slug,
      title: key, knowledgeArea: "Tecnologia", modality: "ONLINE",
      contentHash: "mesmo-registro-original", free: true, officialUrl: url, canonicalUrl: url,
      certificate: true, certificateFree: true, admissionMethod: "NONE", admissionAssessment: false,
      verifiedAt: new Date("2026-10-01T12:00:00Z"), evidenceLocation: url,
      evidenceExcerpt: "Curso a distância gratuito, de ingresso direto e com certificado sem custo.",
      registrationStatus: "OPEN", registrationEnd: "2026-11-01T00:00:00.000Z",
    };
    function connector(
      sourceKey: string,
      offers: NormalizedCourse[],
    ): CourseSourceConnector {
      return {
        sourceKey, sourceName: "Feed controlado", version: "1", automaticPublication: true,
        canRun: async () => ({ allowed: true, reason: "" }),
        collect: async () => offers.map(({ externalId }) => ({
          externalId, originalUrl: url, data: { externalId },
        })),
        normalize: async (item) => offers.find((offer) => offer.externalId === item.externalId)!,
        validate: validateNormalized,
      };
    }
    const candidate = { ...initial, externalId: "456" };
    const rehearsal = await importSource(admin.id, primary.key, true, connector(primary.key, [initial, candidate]));
    assert.equal(rehearsal.itemsPublished, 1);
    assert.equal(rehearsal.itemsPublicationBlocked, 1);
    assert.equal(await db.course.count({ where: { sourceId: primary.id } }), 0);
    assert.equal(await db.rawSourceRecord.count({ where: { sourceId: primary.id } }), 0);

    const fetch = () => db.course.findUniqueOrThrow({ where: { sourceId_externalId: {
      sourceId: primary.id, externalId: initial.externalId,
    } } });
    const publish = (offer: NormalizedCourse) =>
      importSource(admin.id, primary.key, false, connector(primary.key, [offer]));
    const incomplete = { ...initial, certificateFree: null };
    const blocked = await publish(incomplete);
    assert.equal(blocked.itemsPublicationBlocked, 1);
    assert.equal(blocked.itemsSentToReview, 0);
    assert.equal((await fetch()).publishedData, null);
    assert.equal((await publish(initial)).itemsPublished, 1);
    const original = await fetch();
    assert.equal(original.editorialStatus, "PUBLISHED");
    assert.equal((await publishedDetail(slug, new Date("2026-11-01T00:00:00Z")))?.status, "Encerrado");
    assert.equal((await publish(initial)).itemsUnchanged, 1);
    assert.equal((await fetch()).version, original.version);

    const revised = { ...initial, slug: key + "-novo", summary: "Resumo atualizado." };
    assert.equal((await publish(revised)).itemsPublished, 1);
    const updated = await fetch();
    assert.equal(updated.slug, slug);
    assert.equal((await publishedDetail(slug))?.summary, revised.summary);
    assert.equal((await publish({ ...revised, free: null })).itemsPublicationBlocked, 1);
    assert.deepEqual((await fetch()).publishedData, updated.publishedData);
    const invalidDate = await publish({ ...revised, registrationEnd: "data inválida" });
    assert.equal(invalidDate.itemsPublicationBlocked, 1);
    assert.deepEqual((await fetch()).publishedData, updated.publishedData);

    const interrupted = connector(primary.key, [{ ...initial, summary: "Atualização interrompida" }, candidate]);
    interrupted.validate = (offer) => {
      if (offer.externalId === candidate.externalId) throw Error("Falha operacional");
      return validateNormalized(offer);
    };
    await assert.rejects(importSource(admin.id, primary.key, false, interrupted), /interrompida/);
    assert.deepEqual((await fetch()).publishedData, updated.publishedData);

    const repeated = await importSource(admin.id, primary.key, false, connector(primary.key, [initial, initial]));
    assert.equal(repeated.itemsRejected, 2);
    assert.deepEqual((await fetch()).publishedData, updated.publishedData);
    const missingInstitution = await importSource(admin.id, primary.key, false, connector(primary.key, [
      revised, { ...candidate, institutionId: "instituição-inexistente" },
    ]));
    assert.equal(missingInstitution.status, "PARTIALLY_SUCCEEDED");
    assert.equal(missingInstitution.itemsRejected, 1);

    const duplicate = await importSource(admin.id, secondary.key, false, connector(secondary.key, [{
      ...initial, sourceId: secondary.id,
    }]));
    assert.equal(duplicate.itemsPublicationBlocked, 1);
    const other = await db.course.findFirstOrThrow({ where: { sourceId: secondary.id } });
    assert.equal(other.publishedData, null);
    assert.notEqual(other.slug, slug);
    assert.equal(await db.duplicateCandidate.count({ where: {
      OR: [{ firstCourseId: other.id }, { secondCourseId: other.id }],
    } }), 1);

    const beforeRevert = await fetch();
    await assert.rejects(
      transition(admin.id, beforeRevert.id, beforeRevert.version, "revert-automatic", {}, "Coleta posterior alterou o curso"),
      /já foi substituída/,
    );
    assert.equal((await publish({ ...revised, summary: "Atualização a reverter" })).itemsPublished, 1);
    const automated = await fetch();
    await transition(admin.id, automated.id, automated.version, "revert-automatic", {}, "Reverter atualização da coleta");
    let reverted = await fetch();
    assert.deepEqual(reverted.publishedData, updated.publishedData);
    assert.equal(reverted.automaticPublicationPaused, true);
    assert.equal((await publishedDetail(slug))?.summary, revised.summary);
    assert.equal((await publish(initial)).itemsPublicationBlocked, 1);
    await transition(admin.id, reverted.id, reverted.version, "resume-automatic", {}, "Retomar após conferência");
    const current = await fetch();
    await transition(admin.id, current.id, current.version, "archive", {}, "Retirada administrativa");
    const archived = await fetch();
    assert.equal((await publish(initial)).itemsPublicationBlocked, 1);
    assert.equal((await fetch()).version, archived.version);
    assert.equal(await publishedDetail(slug), null);
    await transition(admin.id, archived.id, archived.version, "resume-automatic", {}, "Retomar coleta");
    assert.equal((await publish(initial)).itemsPublished, 1);
    assert.equal((await fetch()).archivedAt, null);
    const republished = await fetch();
    await transition(admin.id, republished.id, republished.version, "revert-automatic", {}, "Restaurar retirada anterior");
    reverted = await fetch();
    assert.equal(await publishedDetail(slug), null);
    assert.equal(reverted.automaticPublicationPaused, true);
    assert.equal(await db.courseChange.count({ where: {
      courseId: current.id, changeType: "AUTO_PUBLISHED", importRunId: { not: null },
      changedByUserId: admin.id,
    } }), 4);
  } finally {
    await db.$disconnect();
  }
});

test("conector demonstrativo publica pelo fluxo padrão quando o piloto está ativo", async () => {
  if (process.env.APP_ENV !== "test") throw Error("Banco isolado obrigatório.");
  const original = process.env.FIXTURE_AUTOMATIC_PUBLICATION;
  const db = database();
  const key = "auto-fixture-" + randomUUID();
  try {
    process.env.FIXTURE_AUTOMATIC_PUBLICATION = "true";
    const admin = await db.administrativeUser.create({
      data: { email: key + "@example.test", name: "Admin", passwordHash: "disabled", role: "ADMIN" },
    });
    const source = await db.source.findUniqueOrThrow({ where: { key: "fixture-ifrs" } });
    assert.equal(new FixtureConnector(source.key).automaticPublication, true);
    const dryRun = await importSource(admin.id, source.key, true);
    assert.match(JSON.stringify(dryRun.metadata), /"automaticPublication":true/);
    assert.ok(dryRun.itemsFound > 0);
    assert.equal(dryRun.itemsSentToReview, 0);
  } finally {
    if (original === undefined) delete process.env.FIXTURE_AUTOMATIC_PUBLICATION;
    else process.env.FIXTURE_AUTOMATIC_PUBLICATION = original;
    await db.$disconnect();
  }
});
