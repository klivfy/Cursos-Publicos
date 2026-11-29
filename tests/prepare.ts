import { database } from "../src/lib/database";
import { hash } from "@node-rs/argon2";
import { seed } from "../scripts/seed";
import { transition } from "../src/modules/editorial/service";
import { publicationErrors } from "../src/modules/courses/rules";
import { readFile } from "node:fs/promises";
import { z } from "zod";
if (
  process.env.APP_ENV !== "test" ||
  !new URL(
    process.env.DATABASE_URL || "postgresql://localhost/invalid",
  ).pathname.endsWith("_test")
)
  throw Error("Preparação exclusiva de banco de testes.");
const email = z.email().parse(process.env.E2E_EMAIL),
  password = z.string().min(14).parse(process.env.E2E_PASSWORD);
const db = database();
try {
  await seed();
  await db.rateLimit.deleteMany();
  const passwordHash = await hash(password, {
    algorithm: 2,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
  const admin = await db.administrativeUser.upsert({
    where: { email },
    update: { passwordHash },
    create: {
      name: "Admin de testes",
      email,
      role: "ADMIN",
      passwordHash,
    },
  });
  if (process.env.E2E_EDITOR_EMAIL) {
    const editorEmail = z.email().parse(process.env.E2E_EDITOR_EMAIL);
    await db.administrativeUser.upsert({
      where: { email: editorEmail },
      update: { passwordHash },
      create: {
        email: editorEmail,
        name: "Editor de testes",
        role: "EDITOR",
        passwordHash,
      },
    });
  }
  const fixtures = z
    .array(z.object({ slug: z.string(), title: z.string() }))
    .parse(JSON.parse(await readFile("public/cursos.json", "utf8")));
  for (const row of await db.course.findMany({
    where: { demo: true, slug: { in: fixtures.map((f) => f.slug) } },
  })) {
    if (publicationErrors({ ...row, editorialStatus: "APPROVED" }).length)
      continue;
    let version = row.version;
    if (row.title !== fixtures.find((f) => f.slug === row.slug)?.title) {
      const fixture = fixtures.find((f) => f.slug === row.slug);
      if (fixture) {
        await transition(
          admin.id,
          row.id,
          version++,
          "edit",
          { title: fixture.title },
          "Restauração de fixture para teste",
        );
      }
    }
    await transition(
      admin.id,
      row.id,
      version++,
      "review",
      {},
      "Revisão de fixture isolada",
    );
    await transition(
      admin.id,
      row.id,
      version++,
      "approve",
      {},
      "Aprovação exclusiva para E2E",
    );
    await transition(
      admin.id,
      row.id,
      version,
      "publish",
      {},
      "Publicação exclusiva no banco de teste",
    );
  }
  const source = await db.source.findUniqueOrThrow({
    where: { key: "evg-catalog-file" },
  });
  if (!source.institutionId) throw Error("Instituição de origem ausente.");
  await db.course.upsert({
    where: { slug: "oferta-e2e-revisao-progressiva" },
    update: {},
    create: {
      slug: "oferta-e2e-revisao-progressiva",
      externalId: "test-progressive-review",
      institutionId: source.institutionId,
      sourceId: source.id,
      title: "Oferta de teste para revisão progressiva",
      knowledgeArea: "Tecnologia",
      contentHash: "synthetic-progressive-review",
      demo: true,
      editorialStatus: "IN_REVIEW",
    },
  });
  console.log("Preparação E2E concluída, sem credenciais na saída.");
} finally {
  await db.$disconnect();
}
