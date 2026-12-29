import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { Prisma } from "@prisma/client";
import { database } from "../src/lib/database";
import {
  authenticate,
  session,
  logout,
} from "../src/modules/authentication/service";
import { updateUser } from "../src/modules/authentication/users";
import {
  csrf,
  requireCsrf,
  requireOrigin,
  digest,
  token,
  rateLimit,
} from "../src/lib/security";
import { importSource } from "../src/modules/imports/service";
import { FixtureConnector } from "../src/connectors/fixtures/connector";
import { PendingOfficialConnector } from "../src/connectors/real/adapter";
import { transition } from "../src/modules/editorial/service";
import {
  createReport,
  redactReport,
  resolveReport,
} from "../src/modules/reports/service";
import { createAlert, alertToken } from "../src/modules/alerts/service";
import { updateSource } from "../src/modules/sources/service";
import { handleAlertRequest } from "../src/modules/privacy/alert-request";
import { reportFilters, reportQueue } from "../src/modules/reports/queue";
import { retentionPreview } from "../src/modules/privacy/retention";
import {
  demoAlertsAvailable,
  privacyReportNotice,
  reportsAvailable,
} from "../src/modules/privacy/config";
import { demoConsentVersion } from "../public/js/privacy.js";
import { catalogQuery, publishedGroup, publishedGroupPaths } from "../src/modules/courses/service";
import { slugify } from "../public/js/ui.js";
import { POST as submitReport } from "../app/api/reports/route";
test("segurança, importação e formulários com persistência real", async (t) => {
  if (process.env.APP_ENV !== "test") throw Error("Banco isolado obrigatório.");
  const db = database();
  const suffix = randomUUID();
  const password = token();
  const admin = await db.administrativeUser.create({
    data: {
      name: "Teste",
      email: suffix + "@example.test",
      passwordHash: await hash(password, {
        algorithm: 2,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
      }),
      role: "ADMIN",
    },
  });
  const operator = await db.administrativeUser.create({
    data: {
      name: "Operador",
      email: "op-" + suffix + "@example.test",
      passwordHash: "disabled",
      role: "OPERATOR",
    },
  });
  try {
    await t.test("sessão opaca, expiração, desativação e CSRF", async () => {
      const value = await authenticate({ email: admin.email, password });
      assert.equal((await session(value))?.id, admin.id);
      assert.notEqual(
        (await db.session.findFirstOrThrow({ where: { userId: admin.id } }))
          .tokenHash,
        value,
      );
      assert.throws(() => requireCsrf(value, "wrong"));
      requireCsrf(value, csrf(value));
      assert.throws(() =>
        requireOrigin(
          new Request("http://localhost", {
            headers: { origin: "https://evil.example" },
          }),
        ),
      );
      await db.session.updateMany({
        where: { userId: admin.id },
        data: { expiresAt: new Date(0) },
      });
      assert.equal(await session(value), null);
      const value2 = await authenticate({ email: admin.email, password });
      await logout(value2);
      assert.equal(await session(value2), null);
      await assert.rejects(
        authenticate({ email: admin.email, password: "wrong" }),
        /incorretos/,
      );
      await db.administrativeUser.update({
        where: { id: admin.id },
        data: { active: false },
      });
      await assert.rejects(
        authenticate({ email: admin.email, password }),
        /incorretos/,
      );
      await db.administrativeUser.update({
        where: { id: admin.id },
        data: { active: true },
      });
      await rateLimit("test", suffix, 1);
      await assert.rejects(rateLimit("test", suffix, 1), /Muitas/);
      await assert.rejects(
        updateUser(operator.id, {
          id: admin.id,
          active: false,
          role: "OPERATOR",
        }),
        /Somente/,
      );
    });
    const source = await db.source.findFirstOrThrow({
      where: { type: "FIXTURE", institution: { acronym: "IFRS" } },
    });
    await t.test("permissão e importação idempotente", async () => {
      await assert.rejects(importSource(operator.id, source.key), /Somente/);
      await assert.rejects(
        updateSource(operator.id, {
          id: source.id,
          active: false,
          collectionAllowed: false,
          collectionFrequency: 3600,
        }),
        /Somente/,
      );
      await importSource(admin.id, source.key);
      const second = await importSource(admin.id, source.key);
      assert.equal(second.itemsCreated, 0);
      assert.equal(second.itemsUpdated, 0);
      assert.ok(second.itemsUnchanged > 0);
      await db.source.update({
        where: { id: source.id },
        data: { collectionAllowed: false },
      });
      await assert.rejects(importSource(admin.id, source.key), /Requer/);
      await db.source.update({
        where: { id: source.id },
        data: { collectionAllowed: true },
      });
      const manual = await db.source.findUniqueOrThrow({
        where: { key: "evg-catalog-file" },
      });
      const settings = {
        id: manual.id,
        collectionAllowed: false,
        collectionFrequency: 86400,
      };
      await updateSource(admin.id, { ...settings, active: false });
      await updateSource(admin.id, { ...settings, active: true });
      await assert.rejects(
        updateSource(admin.id, {
          ...settings,
          active: true,
          collectionAllowed: true,
        }),
        /autorização/,
      );
      await assert.rejects(
        importSource(admin.id, manual.key),
        /não confirmadas/,
      );
      const pending = new PendingOfficialConnector();
      assert.equal(
        (await pending.canRun({ source, maxItems: 10 })).allowed,
        false,
      );
      await assert.rejects(
        pending.collect({ source, maxItems: 10 }),
        /desabilitada/,
      );
    });
    const base = new FixtureConnector(source.key);
    // Slug fixo: a busca por palavras, mais abaixo, depende de este curso estar publicado.
    const course = await db.course.findFirstOrThrow({
      where: { sourceId: source.id, slug: "introducao-a-programacao-com-python" },
    });
    if (course.editorialStatus !== "IN_REVIEW")
      await transition(
        admin.id,
        course.id,
        course.version,
        "review",
        {},
        "Teste",
      );
    await t.test(
      "prévia de retenção separa candidatos e preserva os registros",
      async () => {
        const now = new Date("2026-11-27T12:00:00Z");
        const old = new Date("2025-11-25T12:00:00Z");
        const atLimit = new Date("2026-10-28T12:00:00Z");
        const before = (await retentionPreview(now))
          .candidatesUnderProposedPolicy;
        const alerts = await db.alert.createManyAndReturn({
          data: [
            { active: false, createdAt: old },
            {
              active: false,
              createdAt: old,
              verifiedAt: old,
              unsubscribedAt: old,
            },
            { active: false, createdAt: atLimit },
            { active: true, createdAt: old, verifiedAt: old },
          ].map((state, index) => {
            const email = `retention-${index}-${suffix}@example.test`;
            return {
              ...state,
              email,
              normalizedEmail: email,
              filters: {},
              frequency: "WEEKLY",
              consent: true,
              consentAt: old,
              consentSource: "synthetic-test",
            };
          }),
        });
        const reportCutoff = new Date(now.getTime() - 365 * 86_400_000);
        const reports = await db.userReport.createManyAndReturn({
          data: [
            { status: "DISMISSED", reviewedAt: reportCutoff, resolutionNote: "Decisão de ensaio" },
            { status: "RESOLVED", reviewedAt: new Date(reportCutoff.getTime() + 1), message: "Ainda no prazo" },
            { status: "NEW", reviewedAt: old, message: "Relato em aberto" },
            { status: "RESOLVED", reviewedAt: old },
            { status: "RESOLVED", reviewedAt: old, redactedAt: old },
          ].map((state) => ({ courseId: course.id, category: "OUTDATED", ...state })),
        });
        const result = await retentionPreview(now);
        assert.deepEqual(result.candidatesUnderProposedPolicy, {
          unverifiedAlerts: before.unverifiedAlerts + 1,
          canceledAlerts: before.canceledAlerts + 1,
          resolvedReports: before.resolvedReports + 1,
        });
        assert.equal(result.mode, "read-only");
        assert.ok(!JSON.stringify(result).includes(suffix));
        assert.equal(
          await db.alert.count({
            where: { id: { in: alerts.map((row) => row.id) } },
          }),
          4,
        );
        assert.equal(
          await db.userReport.count({
            where: { id: { in: reports.map((row) => row.id) } },
          }),
          5,
        );
        const withoutPermission = reportFilters({ retencao: "1" });
        assert.equal(withoutPermission.retention, false);
        await db.userReport.update({ where: { id: reports[0].id }, data: { reviewedAt: old } });
        for (const [index, total] of [[0, 1], [2, 0], [3, 0], [4, 0]]) {
          const filters = reportFilters({ retencao: "1", referencia: reports[index].id }, true);
          assert.equal((await reportQueue(filters)).total, total);
        }
      },
    );
    await t.test(
      "exclusão individual exige ADMIN e preserva uma nova inscrição",
      async () => {
        const email = `erase-${suffix}@example.test`;
        const data = {
          email,
          normalizedEmail: email,
          consent: true,
          consentAt: new Date(),
          frequency: "WEEKLY",
          filters: {},
          consentSource: "synthetic-test",
        };
        const original = await db.alert.create({ data });
        const lookup = { action: "lookup", email: email.toUpperCase() };
        const erase = { action: "erase", id: original.id, confirmed: "true" };
        await assert.rejects(
          handleAlertRequest(operator.id, lookup),
          /Somente/,
        );
        await assert.rejects(handleAlertRequest(operator.id, erase), /Somente/);
        await assert.rejects(
          handleAlertRequest(admin.id, { ...erase, confirmed: "false" }),
        );
        assert.equal(
          (await handleAlertRequest(admin.id, lookup)).id,
          original.id,
        );
        await Promise.all([
          handleAlertRequest(admin.id, erase),
          handleAlertRequest(admin.id, erase),
        ]);
        assert.equal(
          (await handleAlertRequest(admin.id, lookup)).id,
          undefined,
        );
        const replacement = await db.alert.create({ data });
        await handleAlertRequest(admin.id, erase);
        assert.equal(
          (await handleAlertRequest(admin.id, lookup)).id,
          replacement.id,
        );
        const events = await db.auditEvent.findMany({
          where: { entityId: original.id },
        });
        assert.equal(events.length, 1);
        assert.equal(events[0].action, "ALERT_ERASED");
        assert.equal(events[0].actorUserId, admin.id);
        assert.deepEqual(events[0].metadata, {});
        assert.ok(!JSON.stringify(events).includes(email));
      },
    );
    let current = await db.course.findUniqueOrThrow({
      where: { id: course.id },
    });
    const evidence = [{
      fields: ["title"],
      url: "https://example.test/curso",
      excerpt: "Título da ficha sintética.",
      checkedOn: "2026-11-26",
    }];
    await transition(admin.id, current.id, current.version, "edit", {
      reviewEvidence: evidence,
      evidenceLocation: "https://example.test/curso",
    }, "Conferência sintética");
    current = await db.course.findUniqueOrThrow({ where: { id: course.id } });
    await transition(
      admin.id,
      course.id,
      current.version,
      "approve",
      {},
      "Teste",
    );
    await transition(
      admin.id,
      course.id,
      current.version + 1,
      "publish",
      {},
      "Teste",
    );
    current = await db.course.findUniqueOrThrow({ where: { id: course.id } });
    const original = current.publishedData;
    const changed = {
      ...base,
      sourceKey: base.sourceKey,
      sourceName: base.sourceName,
      version: "test",
      canRun: base.canRun.bind(base),
      collect: base.collect.bind(base),
      normalize: async (...args: Parameters<typeof base.normalize>) => {
        const value = await base.normalize(...args);
        return {
          ...value,
          free: false,
          title: value.title + " modificado na fonte",
          contentHash: digest("changed" + value.contentHash),
        };
      },
      validate: base.validate,
    };
    await t.test(
      "dry-run não altera cursos; mudança crítica não substitui publicação",
      async () => {
        const dry = await importSource(admin.id, source.key, true, changed);
        assert.ok(dry.itemsUpdated > 0);
        assert.deepEqual(
          (await db.course.findUniqueOrThrow({ where: { id: course.id } }))
            .publishedData,
          original,
        );
        await importSource(admin.id, source.key, false, changed);
        const draft = await db.course.findUniqueOrThrow({
          where: { id: course.id },
        });
        assert.equal(draft.free, false);
        assert.equal(draft.title, current.title);
        assert.equal(draft.evidenceLocation, "https://example.test/curso");
        assert.deepEqual(draft.reviewEvidence, evidence);
        assert.ok(Array.isArray(draft.warnings) && draft.warnings.some((warning) => String(warning).includes("Fonte alterou Título")));
        assert.equal(draft.editorialStatus, "IN_REVIEW");
        assert.deepEqual(draft.publishedData, original);
        assert.ok(
          await db.courseChange.count({
            where: { courseId: course.id, changeType: "CRITICAL" },
          }),
        );
        await assert.rejects(
          transition(
            admin.id,
            course.id,
            draft.version,
            "approve",
            {},
            "Teste",
          ),
          /Gratuidade/,
        );
      },
    );
    await t.test(
      "item inválido produz execução parcial auditável",
      async () => {
        const partial = {
          ...changed,
          collect: async (context: Parameters<typeof base.collect>[0]) => [
            ...(await base.collect(context)),
            {
              externalId: "invalid",
              data: { broken: true } as Prisma.InputJsonValue,
              originalUrl: null,
            },
          ],
          normalize: base.normalize.bind(base),
        };
        const run = await importSource(admin.id, source.key, false, partial);
        assert.equal(run.status, "PARTIALLY_SUCCEEDED");
        assert.equal(run.itemsRejected, 1);
        assert.ok(
          await db.rawSourceRecord.count({
            where: { sourceId: source.id, processingStatus: "REJECTED" },
          }),
        );
      },
    );
    await t.test(
      "falha de conector registra execução sem alterar catálogo",
      async () => {
        const failed = {
          ...changed,
          collect: async () => {
            throw Error("timeout");
          },
        };
        await assert.rejects(
          importSource(admin.id, source.key, false, failed),
          /interrompida/,
        );
        assert.ok(
          await db.importRun.count({
            where: { sourceId: source.id, status: "FAILED" },
          }),
        );
      },
    );
    await t.test(
      "novo registro, duplicata explicável e trava por fonte",
      async () => {
        const items = await base.collect({ source, maxItems: 100 });
        const item = items[0];
        const unique = "curso-teste-" + suffix;
        const source2 = await db.source.create({
          data: {
            key: "fixture-test-" + suffix,
            name: "Fonte de teste",
            type: "FIXTURE",
            institutionId: source.institutionId,
            active: true,
            collectionAllowed: true,
            publicAccessConfirmed: true,
          },
        });
        const newConnector = {
          ...changed,
          collect: async () => [
            {
              ...item,
              externalId: unique,
              data: {
                ...(item.data as Record<string, Prisma.InputJsonValue>),
                slug: unique,
              },
            },
          ],
          normalize: base.normalize.bind(base),
        };
        const run = await importSource(
          admin.id,
          source2.key,
          false,
          newConnector,
        );
        assert.equal(run.itemsCreated, 1);
        const added = await db.course.findUniqueOrThrow({
          where: { slug: unique },
        });
        assert.equal(added.publishedData, null);
        assert.equal(added.editorialStatus, "IN_REVIEW");
        assert.ok(
          await db.duplicateCandidate.count({
            where: {
              OR: [{ firstCourseId: added.id }, { secondCourseId: added.id }],
            },
          }),
        );
        let release!: () => void;
        let signal!: () => void;
        const gate = new Promise<void>((r) => {
            release = r;
          }),
          started = new Promise<void>((r) => {
            signal = r;
          });
        const delayed = {
          ...newConnector,
          collect: async () => {
            signal();
            await gate;
            return newConnector.collect();
          },
        };
        const first = importSource(admin.id, source2.key, false, delayed);
        await started;
        try {
          await assert.rejects(
            importSource(admin.id, source2.key, false, newConnector),
            /execução/,
          );
        } finally {
          release();
        }
        await first;
      },
    );
    await t.test("relato anônimo e resolução identificada", async () => {
      const receipt = await createReport({
        courseId: course.id,
        category: "OUTDATED",
        message: "Verificar prazo",
      });
      const report = await db.userReport.findFirstOrThrow({
        where: { courseId: course.id },
        orderBy: { createdAt: "desc" },
      });
      assert.ok(receipt.message.includes(report.id));
      await resolveReport(operator.id, {
        id: report.id,
        status: "RESOLVED",
        note: "Conferido no exemplo",
      });
      assert.equal(
        (await db.userReport.findUniqueOrThrow({ where: { id: report.id } }))
          .reviewedByUserId,
        operator.id,
      );
      const before = await db.userReport.count();
      await createReport({
        courseId: course.id,
        category: "OTHER",
        website: "spam",
      });
      assert.equal(await db.userReport.count(), before);
      await assert.rejects(
        redactReport(operator.id, report.id, report.version),
        /administradores/,
      );
      await assert.rejects(redactReport(admin.id, report.id, report.version), /O relato mudou/);
      await redactReport(admin.id, report.id, report.version + 1);
      await redactReport(admin.id, report.id, report.version + 1);
      await resolveReport(operator.id, {
        id: report.id,
        status: "RESOLVED",
        note: "O texto de uma tela anterior não reaparece.",
      });
      const redacted = await db.userReport.findUniqueOrThrow({
        where: { id: report.id },
      });
      assert.equal(redacted.message, null);
      assert.equal(redacted.resolutionNote, null);
      assert.ok(redacted.redactedAt);
      const events = await db.auditEvent.findMany({
        where: { action: "REPORT_TEXT_REDACTED", entityId: report.id },
      });
      assert.equal(events.length, 1);
      assert.deepEqual(events[0].metadata, {});
      await assert.rejects(
        createReport({
          courseId: course.id,
          category: "OTHER",
          message: "x".repeat(501),
        }),
      );
      await createReport({ courseId: course.id, category: "BROKEN_LINK" });
    });
    await t.test("API registra os novos motivos e retorna uma referência sem exigir descrição", async () => {
      const origin = new URL(process.env.APP_BASE_URL || "http://localhost:3000").origin;
      const send = (input: object, requestOrigin = origin) => submitReport(new Request(origin + "/api/reports/", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: requestOrigin },
        body: JSON.stringify(input),
      }));
      assert.equal((await send({ courseId: course.id, category: "CONTRADICTION" }, "https://example.test")).status, 403);
      for (const category of ["INCORRECT_INFORMATION", "CONTRADICTION", "COURSE_EXPIRED", "INVALID_COURSE"]) {
        const response = await send({ courseId: course.id, category });
        assert.equal(response.status, 201);
        assert.equal(response.headers.get("cache-control"), "no-store");
        const { reference } = await response.json();
        assert.match(reference, /^[a-z0-9]+$/);
        const record = await db.userReport.findUniqueOrThrow({ where: { id: reference } });
        assert.equal(record.courseId, course.id);
        assert.equal(record.category, category);
        assert.equal(record.message, null);
      }
      assert.equal((await send({ courseId: course.id, category: "NAO_EXISTE" })).status, 400);
      const hidden = await db.course.findFirstOrThrow({
        where: { publishedData: { equals: Prisma.DbNull } },
      });
      assert.equal((await send({ courseId: hidden.id, category: "INVALID_COURSE" })).status, 404);
      const before = await db.userReport.count();
      const bot = await send({ courseId: course.id, category: "OTHER", website: "preenchido" });
      assert.equal(bot.status, 201);
      assert.equal((await bot.json()).reference, undefined);
      assert.equal(await db.userReport.count(), before);
    });
    await t.test(
      "coleta pública depende da configuração de privacidade",
      () => {
        const production = { APP_ENV: "production" };
        const controller = {
          PRIVACY_CONTROLLER_NAME: "Controlador de ensaio",
          PRIVACY_CONTACT_EMAIL: "contato@example.test",
        };
        const disclosure = {
          PRIVACY_REPORT_RETENTION_DAYS: "180",
          PRIVACY_REPORT_RETENTION_INFO: "A conservação por mais tempo exige uma justificativa.",
          PRIVACY_REPORT_SHARING_INFO: "Compartilhamento demonstrativo.",
        };
        assert.equal(reportsAvailable(production), false);
        assert.equal(reportsAvailable({ ...production, ...controller }), false);
        assert.equal(
          reportsAvailable({ ...production, PRIVACY_REPORTS_ENABLED: "true" }),
          false,
        );
        assert.equal(
          reportsAvailable({
            ...production,
            ...controller,
            PRIVACY_REPORTS_ENABLED: "true",
          }),
          false,
        );
        assert.equal(
          reportsAvailable({
            ...production,
            ...controller,
            ...disclosure,
            PRIVACY_REPORTS_ENABLED: "true",
          }),
          true,
        );
        for (const days of [undefined, "0", "1.5", "365 dias"]) {
          assert.equal(reportsAvailable({
            ...production,
            ...controller,
            ...disclosure,
            PRIVACY_REPORT_RETENTION_DAYS: days,
            PRIVACY_REPORTS_ENABLED: "true",
          }), false);
        }
        assert.match(privacyReportNotice(disclosure)?.retention ?? "", /180 dias/);
        assert.equal(reportsAvailable({ NODE_ENV: "production" }), false);
        assert.equal(reportsAvailable({ APP_ENV: "stagin" }), false);
        assert.equal(demoAlertsAvailable(production), false);
        assert.equal(
          demoAlertsAvailable({ APP_ENV: "staging", EMAIL_PROVIDER: "demo" }),
          true,
        );
      },
    );
    await t.test(
      "alerta exige consentimento, preserva cadastro e tokens de uso único",
      async () => {
        const email = "alert-" + suffix + "@example.test",
          filters = { theme: "tecnologia", mode: "On-line", state: "SP" };
        const validInput = {
          email,
          consent: true,
          consentVersion: demoConsentVersion,
          frequency: "WEEKLY",
          filters,
        };
        await assert.rejects(createAlert({ ...validInput, consent: false }));
        await assert.rejects(
          createAlert({ ...validInput, consentVersion: "vencida" }),
        );
        await assert.rejects(
          createAlert({ ...validInput, email: "nao-coletar@example.com" }),
          /endereço fictício/,
        );
        await createAlert(validInput);
        const alert = await db.alert.findUniqueOrThrow({
          where: { normalizedEmail: email },
        });
        assert.equal(alert.active, false);
        assert.equal(alert.verifiedAt, null);
        assert.equal(alert.consentVersion, demoConsentVersion);
        await createAlert({
          ...validInput,
          frequency: "IMMEDIATE",
          filters: { ...filters, theme: "outro" },
        });
        assert.equal(
          (await db.alert.findUniqueOrThrow({ where: { id: alert.id } }))
            .frequency,
          "WEEKLY",
        );
        const verify = token(),
          unsubscribe = token();
        await db.alert.update({
          where: { id: alert.id },
          data: {
            verificationTokenHash: digest(verify),
            unsubscribeTokenHash: digest(unsubscribe),
            consentVersion: null,
          },
        });
        await assert.rejects(alertToken("verify", verify), /expirou/);
        await db.alert.update({
          where: { id: alert.id },
          data: { consentVersion: demoConsentVersion },
        });
        await alertToken("verify", verify);
        await assert.rejects(alertToken("verify", verify), /expirou/);
        await alertToken("unsubscribe", unsubscribe);
        assert.equal(
          (await db.alert.findUniqueOrThrow({ where: { id: alert.id } }))
            .active,
          false,
        );
      },
    );
    await t.test(
      "paginação, busca sem acento e filtro sem seleção",
      async () => {
        const result = await catalogQuery(
          new URLSearchParams({ entry: "Sem seleção", mode: "On-line" }),
          new Date("2026-11-27T12:00Z"),
        );
        assert.ok(result.items.length <= 12);
        assert.equal(result.pageSize, 12);
        assert.ok(
          result.items.every(
            (c) => c.entry === "Sem seleção" && c.mode === "On-line",
          ),
        );
        const now = new Date("2026-11-27T12:00Z");
        const plain = await catalogQuery(new URLSearchParams(), now);
        assert.ok(plain.total > 0);
        for (const query of [
          "utm_source=whatsapp",
          "fbclid=abc",
          "p=-1",
          "p=abc",
          "sort=foo",
          "hours=abc",
          "q=curso",
        ]) {
          const tolerant = await catalogQuery(new URLSearchParams(query), now);
          assert.equal(tolerant.total, plain.total, query);
          assert.equal(tolerant.page, 1, query);
        }
        const open = ["Inscrições abertas", "Fluxo contínuo", "Últimas 48 horas"];
        const ranks = plain.items.map((c) => (open.includes(c.status) ? 0 : 1));
        assert.deepEqual(ranks, [...ranks].sort(), "abertos primeiro");
        const facet = (key: string, value: string) =>
          plain.facets.find((f) => f.key === key && f.value === value)?.count;
        const withCertificate = await catalogQuery(
          new URLSearchParams({ certificate: "Com certificado" }),
          now,
        );
        assert.equal(facet("certificate", "Com certificado"), withCertificate.total);
        const short = await catalogQuery(new URLSearchParams({ hours: "30" }), now);
        assert.equal(facet("hours", "30") ?? 0, short.total);
        const beyond = await catalogQuery(new URLSearchParams("p=999"), now);
        assert.equal(beyond.page, Math.ceil(plain.total / 12));
        assert.ok(beyond.items.length > 0);
        for (const q of ["programação python", "curso de PYTHON", "python, programacao"]) {
          const found = await catalogQuery(new URLSearchParams({ q }), now);
          assert.ok(
            found.items.some((c) => c.slug === "introducao-a-programacao-com-python"),
            q,
          );
        }
        const none = await catalogQuery(
          new URLSearchParams({ q: "python zzzz" }),
          now,
        );
        assert.equal(none.total, 0);

        const byDeadline = await catalogQuery(new URLSearchParams("sort=deadline"), now);
        assert.equal(byDeadline.total, plain.total);
        const ends = byDeadline.items
          .filter((c) => ["Inscrições abertas", "Últimas 48 horas"].includes(c.status))
          .map((c) => c.deadline.match(/(\d\d)\/(\d\d)\/(\d{4})$/))
          .flatMap((m) => (m ? [`${m[3]}${m[2]}${m[1]}`] : []));
        assert.deepEqual(ends, [...ends].sort(), "prazo mais próximo primeiro");
        const closing = await catalogQuery(new URLSearchParams("closing=7"), now);
        assert.equal(facet("closing", "7") ?? 0, closing.total);
        assert.ok(closing.items.every((c) => ["Inscrições abertas", "Últimas 48 horas"].includes(c.status)));

        const course = plain.items[0];
        const institution = await publishedGroup("instituicoes", slugify(course.sigla), now);
        assert.equal(institution?.title, course.institution);
        assert.deepEqual(institution?.filters, [["sigla", course.sigla]]);
        const area = await publishedGroup("areas", slugify(course.area), now);
        assert.equal(area?.title, `Cursos na área de ${course.area}`);
        assert.equal(await publishedGroup("areas", "area-que-nao-existe", now), null);
        assert.ok((await publishedGroupPaths(now)).includes(`areas/${slugify(course.area)}/`));
      },
    );
  } finally {
    await db.$disconnect();
  }
});
