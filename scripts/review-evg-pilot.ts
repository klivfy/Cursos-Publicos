import { readFile } from "node:fs/promises";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { z } from "zod";
import { evgExportUrl, evgSourceKey } from "../src/connectors/real/evg-catalog";
import { database } from "../src/lib/database";
import { publicationIssues } from "../src/modules/courses/rules";
import { resolveDuplicate } from "../src/modules/duplicates/service";
import { readReviewEvidence, reviewEvidenceSchema } from "../src/modules/editorial/evidence";
import { editable, transition } from "../src/modules/editorial/service";

const serviceUrl = "https://www.gov.br/pt-br/servicos/inscrever-se-em-cursos-autoinstrucionais-na-escola-virtual-de-governo";
const manifestSchema = z.object({
  source: z.literal(evgSourceKey),
  checkedAt: z.iso.datetime().refine((value) => new Date(value) <= new Date()),
  duplicate: z.object({
    externalIds: z.tuple([z.literal("318"), z.literal("627")]),
    status: z.literal("DISMISSED"),
    reason: z.string().trim().min(1).max(500),
  }).strict(),
  courses: z.array(z.object({
    externalId: z.string().regex(/^[1-9][0-9]{0,11}$/),
    expectedVersion: z.number().int().positive(),
    title: z.string().trim().min(3).max(250),
    officialUrl: z.url().regex(/^https:\/\/www\.escolavirtual\.gov\.br\/cursos\/[a-z0-9-]+$/),
    workloadHours: z.number().int().positive().max(10000),
    languageCode: z.enum(["pt", "es"]),
    certifierSlug: z.enum(["enap", "tribunal-de-contas-da-uniao"]),
    certifierName: z.string().min(1).max(150),
  }).strict()).min(2).max(10),
}).strict();

const { values } = parseArgs({
  options: {
    apply: { type: "boolean" },
    manifest: { type: "string", default: "docs/connectors/evg-piloto-f3.json" },
  },
});
const db = database();

try {
  const manifest = manifestSchema.parse(JSON.parse(await readFile(values.manifest, "utf8")));
  const ids = manifest.courses.map(({ externalId }) => externalId);
  if (new Set(ids).size !== ids.length || !manifest.duplicate.externalIds.every((id) => ids.includes(id)))
    throw Error("O piloto exige identificadores distintos e deve incluir os dois cursos comparados.");

  const source = await db.source.findUniqueOrThrow({ where: { key: manifest.source } });
  if (source.platformName !== "Escola Virtual Gov")
    throw Error("A origem precisa estar configurada com a plataforma Escola Virtual Gov.");
  const rows = await db.course.findMany({
    where: { sourceId: source.id, externalId: { in: ids }, demo: false },
  });
  const [first, second] = manifest.duplicate.externalIds.map((id) => rows.find((course) => course.externalId === id));
  if (!first || !second) throw Error("As duas ofertas da EV.G são necessárias para comparar a duplicata.");
  const duplicate = await db.duplicateCandidate.findFirst({
    where: {
      OR: [
        { firstCourseId: first.id, secondCourseId: second.id },
        { firstCourseId: second.id, secondCourseId: first.id },
      ],
    },
  });
  if (!duplicate || !["PENDING", manifest.duplicate.status].includes(duplicate.status))
    throw Error("O candidato a duplicata ficou ausente ou recebeu uma decisão diferente.");

  const checkedOn = manifest.checkedAt.slice(0, 10);
  const prepared: { course: (typeof rows)[number]; input: z.input<typeof editable>; unchanged: boolean }[] = [];
  for (const item of manifest.courses) {
    const expectedCertifier = item.certifierSlug === "enap"
      ? "Enap - Escola Nacional de Administração Pública"
      : "Tribunal de Contas da União";
    if (item.certifierName !== expectedCertifier)
      throw Error(`Certificador divergente na oferta ${item.externalId}.`);
    const course = rows.find(({ externalId }) => externalId === item.externalId);
    if (!course || course.title !== item.title)
      throw Error(`Oferta ${item.externalId} ausente ou com título divergente.`);
    const raw = await db.rawSourceRecord.findFirst({
      where: { sourceId: source.id, externalId: item.externalId },
      orderBy: [{ fetchedAt: "desc" }, { id: "desc" }],
      select: { rawData: true },
    });
    z.object({
      "Tipo de Oferta": z.literal("Curso Aberto"),
      Certificador: z.literal(item.certifierName),
    }).parse(raw?.rawData);
    const certifier = await db.institution.findUniqueOrThrow({ where: { slug: item.certifierSlug } });
    const language = item.languageCode === "es" ? "Espanhol" : "Português";
    const evidence = reviewEvidenceSchema.parse([
      {
        fields: ["title", "officialUrl", "platformName", "workloadHours", "languageCode", "registrationStatus"],
        url: item.officialUrl,
        excerpt: `${item.title}. A ficha da EV.G identifica a oferta com inscrições abertas, ${item.workloadHours}h e idioma ${language}.`,
        checkedOn,
      },
      {
        fields: ["free", "certificate"],
        url: item.officialUrl,
        excerpt: "O curso é gratuito e inclui certificado após o cumprimento dos requisitos.",
        checkedOn,
      },
      {
        fields: ["admissionMethod", "admissionAssessment", "lottery", "continuousEnrollment"],
        url: item.officialUrl,
        excerpt: "Você pode se inscrever a qualquer momento e iniciar em seguida. Entre ou crie sua conta para realizar a inscrição.",
        checkedOn,
      },
      {
        fields: ["modality", "certificateFree", "certificateRequirements"],
        url: serviceUrl,
        excerpt: "O serviço é on-line e gratuito, incluindo a emissão do certificado. A emissão exige nota mínima e cumprimento da carga horária mínima. A ficha atual identifica uma oferta aberta com certificado.",
        checkedOn,
      },
      {
        fields: ["certifyingInstitutionId"],
        url: evgExportUrl,
        excerpt: `CSV oficial, ID ${item.externalId}, classificado como Curso Aberto. Certificador informado: ${item.certifierName}.`,
        checkedOn,
      },
    ]);
    const input = {
      officialUrl: item.officialUrl,
      workloadHours: item.workloadHours,
      languageCode: item.languageCode,
      certifyingInstitutionId: certifier.id,
      free: true,
      modality: "ONLINE",
      admissionMethod: "NONE",
      admissionAssessment: false,
      lottery: false,
      registrationStatus: "CONTINUOUS",
      continuousEnrollment: true,
      certificate: true,
      certificateFree: true,
      certificateRequirements: "Atingir a nota mínima e cumprir a carga horária mínima nos prazos da oferta.",
      evidenceExcerpt: "A ficha informa inscrição com início imediato, gratuidade e certificado após cumprir os requisitos. O serviço no Gov.br confirma gratuidade da emissão.",
      evidenceLocation: item.officialUrl,
      verifiedAt: manifest.checkedAt,
      reviewEvidence: evidence,
    } satisfies z.input<typeof editable>;
    const patch = editable.parse(input);
    const current = { ...course, reviewEvidence: readReviewEvidence(course.reviewEvidence) };
    const unchanged = Object.entries(patch).every(([key, value]) =>
      isDeepStrictEqual(current[key as keyof typeof current], value),
    );
    if (!unchanged && (course.version !== item.expectedVersion || course.editorialStatus !== "IN_REVIEW"))
      throw Error(`A oferta ${item.externalId} mudou desde a conferência. Revise a versão antes de aplicar.`);
    const issues = publicationIssues({ ...course, ...patch }, { requireApproval: false });
    if (issues.length)
      throw Error(`Oferta ${item.externalId} incompleta: ${issues.map(({ message }) => message).join(". ")}`);
    prepared.push({ course, input, unchanged });
  }

  const differentLanguages = manifest.duplicate.externalIds.map((id) =>
    prepared.find(({ course }) => course.externalId === id)?.input.languageCode,
  );
  if (differentLanguages[0] === differentLanguages[1])
    throw Error("A justificativa da duplicata exige idiomas diferentes.");

  if (values.apply) {
    const actor = await db.administrativeUser.findUnique({
      where: { email: process.env.ADMIN_BOOTSTRAP_EMAIL ?? "" },
    });
    if (!actor?.active || actor.role === "OPERATOR")
      throw Error("Configure ADMIN_BOOTSTRAP_EMAIL com um editor ou administrador ativo.");
    for (const { course, input, unchanged } of prepared) {
      if (!unchanged)
        await transition(actor.id, course.id, course.version, "edit", input, "Revisão documentada das ofertas do piloto da EV.G.");
    }
    if (duplicate.status === "PENDING")
      await resolveDuplicate(actor.id, {
        id: duplicate.id, status: manifest.duplicate.status, reason: manifest.duplicate.reason, expectedStatus: "PENDING",
      });
  }
  console.log(JSON.stringify({
    mode: values.apply ? "apply" : "preview",
    proposedReviews: prepared.length,
    changed: prepared.filter(({ unchanged }) => !unchanged).length,
    unchanged: prepared.filter(({ unchanged }) => unchanged).length,
    duplicate: manifest.duplicate,
    courses: prepared.map(({ course, input }) => ({
      externalId: course.externalId, title: course.title, certifierId: input.certifyingInstitutionId,
      language: input.languageCode, state: course.editorialStatus,
    })),
  }, null, 2));
} finally {
  await db.$disconnect();
}
