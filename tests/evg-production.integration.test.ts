import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { database } from "../src/lib/database";
import { importSource } from "../src/modules/imports/service";
import {
  EvgCatalogFile,
  evgHeaders,
  evgSourceKey,
} from "../src/connectors/real/evg-catalog";

const row = (id: string) => [
  id,
  "Curso de ensaio " + id,
  "Gestão Pública",
  "",
  "Enap",
  "",
  "12",
  "30",
  "Curso Aberto",
  "",
  "",
  "",
  "30/11/26",
];
const csv = (ids: string[]) =>
  Buffer.from(
    evgHeaders.join("|") +
      "\n" +
      ids.map((id) => row(id).map((v) => `"${v}"`).join("|")).join("\n"),
  );

test("importação confirmada para produção só grava após simulação do mesmo arquivo e lote", async () => {
  if (process.env.APP_ENV !== "test")
    throw Error("Use banco isolado e APP_ENV=test");
  const db = database();
  const dir = await mkdtemp(join(tmpdir(), "curso-publico-evg-producao-"));
  const path = join(dir, "catalogo.csv");
  try {
    const admin = await db.administrativeUser.create({
      data: {
        email: randomUUID() + "@example.test",
        name: "Administrador ensaio EV.G",
        role: "ADMIN",
        passwordHash: "disabled-test-user",
        active: true,
      },
    });
    const base = 900000 + Math.floor(Math.random() * 90000) * 10;
    await writeFile(path, csv([0, 1, 2].map((i) => String(base + i))));
    const batch = (offset: number) =>
      EvgCatalogFile.fromFile(path, "2026-11-30", offset, 2, {
        productionConfirmed: true,
      });

    await assert.rejects(
      importSource(admin.id, evgSourceKey, false, await batch(0)),
      /simule antes/,
      "sem simulação prévia, a gravação é recusada",
    );

    await importSource(admin.id, evgSourceKey, true, await batch(1));
    await assert.rejects(
      importSource(admin.id, evgSourceKey, false, await batch(0)),
      /simule antes/,
      "simular outro lote não habilita este",
    );

    const rehearsal = await importSource(
      admin.id,
      evgSourceKey,
      true,
      await batch(0),
    );
    assert.equal(rehearsal.itemsCreated, 2);
    assert.equal(
      await db.course.count({
        where: { externalId: { in: [String(base), String(base + 1)] } },
      }),
      0,
      "a simulação não grava cursos",
    );

    const run = await importSource(admin.id, evgSourceKey, false, await batch(0));
    assert.equal(run.itemsCreated, 2);
    const courses = await db.course.findMany({
      where: { externalId: { in: [String(base), String(base + 1)] } },
      select: { editorialStatus: true, publishedAt: true },
    });
    assert.equal(courses.length, 2);
    for (const course of courses) {
      assert.equal(course.editorialStatus, "IN_REVIEW");
      assert.equal(course.publishedAt, null, "a importação nunca publica");
    }

    const audit = await db.auditEvent.findFirst({
      where: { entityType: "ImportRun", entityId: run.id, action: "IMPORT" },
    });
    const metadata = audit?.metadata as Record<string, unknown>;
    assert.equal(metadata.productionConfirmed, true);
    assert.equal(metadata.offset, 0);
    assert.equal(metadata.limit, 2);
    assert.match(String(metadata.csvSha256), /^[0-9a-f]{64}$/);
    assert.equal(metadata.environment, "test");
  } finally {
    await rm(dir, { recursive: true, force: true });
    await db.$disconnect();
  }
});
