import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { CourseSourceConnector, SourceSnapshot } from "../src/connectors/core";
import { validateNormalized } from "../src/connectors/core";
import { sourceConnector } from "../src/connectors/registry";
import { GET } from "../app/api/internal/collections/route";
import { database } from "../src/lib/database";
import { catalogQuery, publishedDetail } from "../src/modules/courses/service";
import { transition } from "../src/modules/editorial/service";
import { updateSource } from "../src/modules/sources/service";
import { runDueCollection } from "../src/modules/imports/scheduler";

test("coleta agendada reprograma falhas e distingue ausência, expiração e retirada", async () => {
  if (process.env.APP_ENV !== "test") throw Error("Banco isolado obrigatório.");
  const previous = {
    COLLECTION_WORKER_ENABLED: process.env.COLLECTION_WORKER_ENABLED,
    COLLECTION_WORKER_EMAIL: process.env.COLLECTION_WORKER_EMAIL,
    FIXTURE_AUTOMATIC_PUBLICATION: process.env.FIXTURE_AUTOMATIC_PUBLICATION,
    CRON_SECRET: process.env.CRON_SECRET,
  };
  const db = database();
  const key = "agenda-" + randomUUID();
  const expires = "2035-05-01T03:00:00.000Z";
  try {
    process.env.CRON_SECRET = randomUUID() + randomUUID();
    process.env.COLLECTION_WORKER_ENABLED = "false";
    const endpoint = "http://localhost/api/internal/collections/";
    assert.equal((await GET(new Request(endpoint))).status, 401);
    const disabled = await GET(new Request(endpoint, {
      headers: { Authorization: "Bearer " + process.env.CRON_SECRET },
    }));
    assert.deepEqual(await disabled.json(), { outcome: "disabled" });

    const institution = await db.institution.findFirstOrThrow({ where: { acronym: "IFRS" } });
    const worker = await db.administrativeUser.create({
      data: { email: key + "@example.test", name: "Executor", passwordHash: "disabled", role: "ADMIN" },
    });
    const source = await db.source.create({
      data: {
        key, name: key, type: "API", institutionId: institution.id, collectionFrequency: 3600,
        active: true, publicAccessConfirmed: true, collectionAllowed: true,
        collectionLeaseUntil: new Date(0), collectionLeaseId: "interrompida",
      },
    });
    process.env.COLLECTION_WORKER_ENABLED = "true";
    process.env.COLLECTION_WORKER_EMAIL = worker.email;
    process.env.FIXTURE_AUTOMATIC_PUBLICATION = "false";

    const offer = (externalId: string) => ({
      externalId, originalUrl: `https://example.test/cursos/${key}/${externalId}`,
      data: { externalId },
    });
    const a = offer("a");
    const b = offer("b");
    let collect = async (): Promise<SourceSnapshot> => ({ items: [a, b], complete: true });
    const connector: CourseSourceConnector = {
      sourceKey: key, sourceName: key, version: "1", automaticPublication: true,
      canRun: async () => ({ allowed: true, reason: "" }),
      collect: async () => { throw Error("Use a coleta com cobertura declarada."); },
      collectSnapshot: async () => collect(),
      normalize: async ({ externalId, originalUrl }) => ({
        sourceId: source.id, institutionId: institution.id, externalId,
        slug: `${key}-${externalId}`, title: `${key} ${externalId}`, knowledgeArea: "Tecnologia",
        modality: "ONLINE", free: true, officialUrl: originalUrl, certificate: true,
        certificateFree: true, admissionMethod: "NONE", admissionAssessment: false,
        registrationStatus: "OPEN", registrationEnd: externalId === "b" ? expires : null,
        contentHash: externalId, verifiedAt: new Date("2026-10-01T12:00:00Z"),
        evidenceExcerpt: "Curso gratuito a distância, com inscrição direta e certificado grátis.",
        evidenceLocation: originalUrl,
      }),
      validate: validateNormalized,
    };
    const tick = () => runDueCollection((row) => row.key === key ? connector : sourceConnector(row));
    const sourceState = () => db.source.findUniqueOrThrow({ where: { id: source.id } });
    const course = () => db.course.findUniqueOrThrow({
      where: { sourceId_externalId: { sourceId: source.id, externalId: "b" } },
    });
    const due = (newInterval = false) => db.source.update({
      where: { id: source.id },
      data: {
        nextRunAt: new Date(0),
        ...(newInterval && { lastCompleteCollectionAt: new Date(Date.now() - 3601_000) }),
      },
    });
    const expectRetry = async (seconds: number, failures: number) => {
      const state = await sourceState();
      assert.equal(state.collectionFailures, failures);
      assert.equal(state.collectionLeaseId, null);
      assert.equal(state.nextRunAt!.getTime() - state.lastErrorAt!.getTime(), seconds * 1000);
    };

    let enter!: () => void;
    let release!: () => void;
    const entered = new Promise<void>((resolve) => { enter = resolve; });
    const ready = new Promise<void>((resolve) => { release = resolve; });
    collect = async () => { enter(); await ready; return { items: [a, b], complete: true }; };
    const first = tick();
    await entered;
    try {
      assert.deepEqual(await tick(), { outcome: "idle" });
    } finally {
      release();
    }
    assert.equal((await first).outcome, "succeeded");
    assert.equal((await course()).editorialStatus, "PUBLISHED");
    assert.equal((await publishedDetail(`${key}-b`, new Date(Date.parse(expires) - 1)))?.status, "Últimas 48 horas");
    assert.equal((await publishedDetail(`${key}-b`, new Date(expires)))?.status, "Encerrado");
    const open = await catalogQuery(new URLSearchParams({ q: key, status: "Inscrições abertas" }), new Date(expires));
    assert.deepEqual(open.items.map(({ slug }) => slug), [`${key}-a`]);
    assert.equal(open.items[0].assessment, "Não informada");
    assert.ok(!open.facets.some(({ key: facet, value }) => facet === "assessment" && value === "UNKNOWN"));
    const unknown = await catalogQuery(new URLSearchParams({ q: key, assessment: "Não informada" }), new Date(expires));
    assert.deepEqual(unknown.items.map(({ slug }) => slug), [`${key}-a`]);
    assert.deepEqual(await tick(), { outcome: "idle" });

    collect = async () => ({ items: [a], complete: true });
    await due(true);
    assert.equal((await tick()).outcome, "succeeded");
    assert.equal((await course()).missedCompleteCollections, 1);
    await due();
    await tick();
    assert.equal((await course()).missedCompleteCollections, 1, "mesmo intervalo não conta novamente");

    const snapshot = (await course()).publishedData;
    collect = async () => ({ items: [a], complete: false });
    await due(true);
    assert.equal((await tick()).outcome, "partial");
    await expectRetry(900, 1);
    collect = async () => { throw Error("Fonte indisponível"); };
    await due();
    assert.equal((await tick()).outcome, "failed");
    await expectRetry(1800, 2);
    collect = async () => ({ items: [], complete: true });
    await due();
    assert.equal((await tick()).outcome, "failed");
    await expectRetry(3600, 3);
    assert.equal((await course()).missedCompleteCollections, 1);
    assert.deepEqual((await course()).publishedData, snapshot);

    collect = async () => ({ items: [a], complete: true });
    await due(true);
    assert.equal((await tick()).outcome, "succeeded");
    assert.equal((await course()).missedCompleteCollections, 2);
    assert.equal((await sourceState()).collectionFailures, 0);
    assert.ok(await publishedDetail(`${key}-b`));

    const withdrawal = {
      externalId: b.externalId, reason: "REMOVED" as const, evidenceUrl: b.originalUrl,
    };
    collect = async () => ({ items: [a, b], complete: true, withdrawals: [withdrawal] });
    await due();
    assert.equal((await tick()).outcome, "partial");
    assert.equal((await course()).archivedAt, null);
    collect = async () => ({ items: [a], complete: true, withdrawals: [withdrawal] });
    await due();
    assert.equal((await tick()).outcome, "succeeded");
    assert.equal(await publishedDetail(`${key}-b`), null);
    assert.deepEqual((await course()).publishedData, snapshot);
    const history = await db.courseChange.findFirstOrThrow({
      where: { courseId: (await course()).id, changeType: "AUTO_WITHDRAWN" },
    });
    assert.ok(history.importRunId);
    assert.match(JSON.stringify(history.afterData), /evidenceUrl/);

    const withdrawn = await course();
    await transition(worker.id, withdrawn.id, withdrawn.version, "revert-automatic", {}, "Retirada reportada por engano");
    assert.ok(await publishedDetail(`${key}-b`));
    assert.equal((await course()).automaticPublicationPaused, true);

    const fixture = await db.source.findUniqueOrThrow({ where: { key: "fixture-ifrs" } });
    const fixtureConnector = sourceConnector(fixture);
    const fixtureItems = await fixtureConnector.collect({ source: fixture, maxItems: 100 });
    let enterFixture!: () => void;
    let releaseFixture!: () => void;
    const enteredFixture = new Promise<void>((resolve) => { enterFixture = resolve; });
    const readyFixture = new Promise<void>((resolve) => { releaseFixture = resolve; });
    const countRuns = () => db.importRun.count({ where: { sourceId: fixture.id } });
    const runs = await countRuns();
    await db.source.update({ where: { id: fixture.id }, data: { nextRunAt: new Date(0) } });
    const pending = runDueCollection((row) => row.key === fixture.key ? {
      sourceKey: fixture.key, sourceName: fixture.name, version: fixtureConnector.version, automaticPublication: true,
      canRun: (context) => fixtureConnector.canRun(context),
      collect: (context) => fixtureConnector.collect(context),
      normalize: (item, context) => fixtureConnector.normalize(item, context),
      validate: fixtureConnector.validate,
      collectSnapshot: async () => { enterFixture(); await readyFixture; return { items: fixtureItems, complete: true }; },
    } : sourceConnector(row));
    await enteredFixture;
    try {
      const config = { id: fixture.id, collectionFrequency: fixture.collectionFrequency, active: true };
      await updateSource(worker.id, { ...config, collectionAllowed: false });
      await updateSource(worker.id, { ...config, collectionAllowed: true });
    } finally {
      releaseFixture();
    }
    assert.equal((await pending).outcome, "deferred");
    assert.equal(await countRuns(), runs);
    const resumed = await db.source.findUniqueOrThrow({ where: { id: fixture.id } });
    assert.equal(resumed.collectionLeaseId, null);
    assert.equal(resumed.nextRunAt, null);
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await db.$disconnect();
  }
});
