import { database } from "../src/lib/database";
import { hash } from "@node-rs/argon2";
import { seed } from "../scripts/seed";
import { transition } from "../src/modules/editorial/service";
import { publicationIssues } from "../src/modules/courses/rules";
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
    if (publicationIssues(row, { requireApproval: false }).length)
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
    if (row.slug === "introducao-a-programacao-com-python") {
      await transition(
        admin.id, row.id, version++, "edit",
        { evidenceLocation: "https://example.test/cursos/revisao-com-uma-url-de-evidencia-comprida-sem-espacos" },
        "Validação de refluxo com endereço de evidência longo",
      );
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
      demo: false,
      editorialStatus: "IN_REVIEW",
    },
  });
  await db.course.createMany({
    data: Array.from({ length: 23 }, (_, i) => {
      const code = String(i).padStart(2, "0");
      return {
        slug: "e2e-lote-" + code,
        externalId: "e2e-lote-" + code,
        institutionId: source.institutionId!,
        offeringInstitutionId: source.institutionId!,
        sourceId: source.id,
        title: (i === 0 ? "=" : "") + "Lote teste " + code,
        knowledgeArea: "Teste",
        contentHash: "synthetic-batch-" + code,
        editorialStatus: "IN_REVIEW" as const,
        free: i !== 22,
        modality: "ONLINE" as const,
        admissionMethod: "NONE" as const,
        admissionAssessment: false,
        certificate: true,
        certificateFree: true,
        verifiedAt: new Date("2026-11-26T00:00Z"),
        evidenceExcerpt: "Evidência da oferta sintética.",
        officialUrl: "https://example.test/lote/" + code,
      };
    }),
    skipDuplicates: true,
  });
  const dashboardInstitution = await db.institution.upsert({
    where: { slug: "e2e-instituicao-painel" },
    update: {},
    create: { slug: "e2e-instituicao-painel", name: "Instituição de teste do painel", acronym: "ITP", publicSphere: "FEDERAL" },
  });
  const dashboardSource = await db.source.upsert({
    where: { key: "e2e-fonte-painel" },
    update: {},
    create: {
      key: "e2e-fonte-painel", name: "Fonte de teste do painel", type: "MANUAL",
      institutionId: dashboardInstitution.id, lastErrorMessage: "Falha simulada.", lastErrorAt: new Date(),
    },
  });
  const dashboardCourses = await db.course.createManyAndReturn({
    data: Array.from({ length: 34 }, (_, i) => ({
      slug: "e2e-painel-" + i, externalId: "e2e-painel-" + i, title: "Oferta do painel " + i,
      sourceId: dashboardSource.id, institutionId: dashboardInstitution.id, knowledgeArea: "Teste",
      contentHash: "synthetic-dashboard-" + i, editorialStatus: "IN_REVIEW" as const,
    })),
    skipDuplicates: true,
  });
  if (dashboardCourses.length) {
    const [first, second] = dashboardCourses;
    await db.duplicateCandidate.create({
      data: { firstCourseId: first.id, secondCourseId: second.id, score: 85, reasons: [] },
    });
    await db.userReport.createMany({ data: [
      { courseId: first.id, category: "BROKEN_LINK", status: "NEW" },
      { courseId: second.id, category: "OUTDATED", status: "RESOLVED" },
    ] });
    const publication = await db.course.create({ data: {
      slug: "e2e-publicacao-painel", externalId: "e2e-publicacao-painel", title: "Publicação do painel",
      sourceId: dashboardSource.id, institutionId: dashboardInstitution.id, knowledgeArea: "Teste",
      contentHash: "synthetic-dashboard-publication", editorialStatus: "IN_REVIEW", summary: "Resumo publicado do teste.",
      free: true, modality: "ONLINE", admissionMethod: "NONE", admissionAssessment: false,
      certificate: true, certificateFree: true, officialUrl: "https://example.test/painel",
      evidenceExcerpt: "Evidência sintética.", verifiedAt: new Date(),
    } });
    await transition(admin.id, publication.id, 1, "approve", {}, "Fixture de aprovação.");
    await transition(admin.id, publication.id, 2, "publish", {}, "Fixture de publicação.");
    await transition(admin.id, publication.id, 3, "edit", { summary: "Resumo em revisão do teste." }, "Fixture de comparação.");
    await db.auditEvent.createMany({
      data: Array.from({ length: 32 }, () => ({
        actorUserId: admin.id, action: "edit", entityType: "Course", entityId: publication.id,
        metadata: { contact: "privado@example.test", marker: "metadado privado de teste" },
      })),
    });
  }
  console.log("Preparação E2E concluída, sem credenciais na saída.");
} finally {
  await db.$disconnect();
}
