import test from "node:test";
import assert from "node:assert/strict";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { database } from "../src/lib/database";
import { seed } from "../scripts/seed";
import { catalogQuery, listPublished, publishedDetail } from "../src/modules/courses/service";
import { transition } from "../src/modules/editorial/service";
test("seed idempotente, papéis, aprovação, snapshot, histórico e concorrência", async () => {
  if (process.env.APP_ENV !== "test")
    throw Error("Use banco isolado e APP_ENV=test");
  const db = database();
  try {
    await seed();
    const again = await seed();
    assert.equal(again.created, 0);
    const operator = await db.administrativeUser.create({
      data: {
        email: randomUUID() + "@example.test",
        name: "Operador teste",
        role: "OPERATOR",
        passwordHash: "disabled-test-user",
        active: true,
      },
    });
    const editor = await db.administrativeUser.create({
      data: {
        email: randomUUID() + "@example.test",
        name: "Editor teste",
        role: "EDITOR",
        passwordHash: "disabled-test-user",
        active: true,
      },
    });
    const base = await db.course.findUniqueOrThrow({
      where: { slug: "introducao-a-programacao-com-python" },
    });
    await assert.rejects(
      transition(operator.id, base.id, base.version, "approve", {}, "teste"),
      /Permissão/,
    );
    await transition(
      editor.id,
      base.id,
      base.version,
      "approve",
      {},
      "Revisado para demonstração",
    );
    await transition(
      editor.id,
      base.id,
      base.version + 1,
      "publish",
      {},
      "Publicação demonstrativa",
    );
    assert.ok(
      (await listPublished({ q: "Python" }, new Date("2026-11-26Z"))).total >=
        1,
    );
    const published = await db.course.findUniqueOrThrow({
      where: { id: base.id },
    });
    const snapshot = published.publishedData as Prisma.JsonObject;
    const { certificateFree, ...legacySnapshot } = snapshot;
    assert.equal(certificateFree, null);
    const setSnapshot = (publishedData: Prisma.InputJsonObject) =>
      db.course.update({ where: { id: base.id }, data: { publishedData } });
    try {
      await setSnapshot({ ...legacySnapshot, demo: false });
      assert.equal((await publishedDetail(base.slug))?.slug, base.slug);
      await setSnapshot({ ...snapshot, registrationEnd: "inválido", workloadHours: "99999999999" });
      const query = new URLSearchParams({ q: "Python", sort: "hours", hours: "100" });
      assert.ok(!(await catalogQuery(query)).items.some((course) => course.slug === base.slug));
      assert.equal(await publishedDetail(base.slug), null);
      await setSnapshot({ ...snapshot, verifiedAt: "inválido" });
      assert.equal(await publishedDetail(base.slug), null);
    } finally {
      await setSnapshot(snapshot as Prisma.InputJsonObject);
    }
    await transition(
      operator.id,
      base.id,
      published.version,
      "edit",
      { title: "Título em revisão" },
      "Correção em análise",
    );
    const draft = await db.course.findUniqueOrThrow({ where: { id: base.id } });
    assert.deepEqual(draft.publishedData, published.publishedData);
    await assert.rejects(
      transition(editor.id, base.id, published.version, "archive", {}, "teste"),
      /Conflito/,
    );
    assert.ok(
      (await db.courseChange.count({ where: { courseId: base.id } })) >= 4,
    );
    const concurrent = await Promise.allSettled([
      transition(
        operator.id,
        base.id,
        draft.version,
        "edit",
        { summary: "A" },
        "concorrência",
      ),
      transition(
        operator.id,
        base.id,
        draft.version,
        "edit",
        { summary: "B" },
        "concorrência",
      ),
    ]);
    assert.equal(concurrent.filter((r) => r.status === "fulfilled").length, 1);
  } finally {
    await db.$disconnect();
  }
});
