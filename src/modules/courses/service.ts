import { logEvent } from "../../lib/security";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { cleanQuery, pageSize, searchWords } from "../../../public/js/catalog-query.js";
import { slugify } from "../../../public/js/ui.js";
import { database } from "../../lib/database";
import { present, type PublishedRow } from "./presentation";
export function parseQuery(params: URLSearchParams) {
  const clean = cleanQuery(params);
  return {
    params: clean,
    q: clean.get("q") || "",
    page: Math.min(Number(clean.get("p") || 1), 1000),
    sort: clean.get("sort") || "",
  };
}
const expressions: Record<string, Prisma.Sql> = {
  area: Prisma.sql`d->>'knowledgeArea'`,
  sigla: Prisma.sql`acronym`,
  sphere: Prisma.sql`sphere`,
  uf: Prisma.sql`d->>'stateCode'`,
  city: Prisma.sql`d->>'city'`,
  education: Prisma.sql`d->>'minimumEducation'`,
  assessment: Prisma.sql`CASE d->>'courseAssessmentType' WHEN 'UNKNOWN' THEN 'Não informada' ELSE d->>'courseAssessmentType' END`,
  mode: Prisma.sql`CASE d->>'modality' WHEN 'ONLINE' THEN 'On-line' WHEN 'IN_PERSON' THEN 'Presencial' ELSE 'Híbrido' END`,
  entry: Prisma.sql`CASE WHEN d->>'lottery'='true' OR d->>'admissionMethod'='LOTTERY' THEN 'Seleção por sorteio' WHEN d->>'admissionMethod'='NONE' AND d->>'admissionAssessment'='false' THEN 'Sem seleção' WHEN d->>'admissionMethod'='FIRST_COME' THEN 'Ordem de inscrição' ELSE 'Informação a confirmar' END`,
};
const openStatuses = Prisma.sql`'Inscrições abertas','Fluxo contínuo','Últimas 48 horas'`;
// Filtros com regra própria na consulta; aqui servem só para contar as opções.
const countOnly: Record<string, Prisma.Sql> = {
  status: Prisma.sql`status`,
  certificate: Prisma.sql`CASE WHEN d->>'certificate'='true' THEN 'Com certificado' END`,
  hours: Prisma.sql`CASE WHEN workload_hours<=30 THEN '30' END`,
};
function base(now: Date) {
  const demo =
    process.env.APP_ENV === "production"
      ? Prisma.sql`AND d->>'demo'='false'`
      : Prisma.empty;
  return Prisma.sql`WITH published AS (SELECT c."publishedData" d,i.name institution,i.acronym,CASE i."publicSphere" WHEN 'FEDERAL' THEN 'Federal' WHEN 'STATE' THEN 'Estadual' ELSE 'Municipal' END sphere,s.name source,c."publishedAt" FROM "Course" c JOIN "Institution" i ON i.id=c."publishedData"->>'institutionId' JOIN "Source" s ON s.id=c."publishedData"->>'sourceId' WHERE c."publishedData" IS NOT NULL AND c."archivedAt" IS NULL),
 visible AS (
   SELECT *,
     CASE WHEN pg_input_is_valid(d->>'registrationStart', 'timestamp with time zone')
          THEN (d->>'registrationStart')::timestamptz END AS registration_start,
     CASE WHEN pg_input_is_valid(d->>'registrationEnd', 'timestamp with time zone')
          THEN (d->>'registrationEnd')::timestamptz END AS registration_end,
     CASE WHEN pg_input_is_valid(d->>'workloadHours', 'integer')
          THEN (d->>'workloadHours')::int END AS workload_hours
   FROM published WHERE d->>'free'='true' ${demo}
 ),
 items AS (
   SELECT *, CASE
     WHEN d->>'registrationStatus'='CLOSED' OR registration_end<=${now} THEN 'Encerrado'
     WHEN d->>'registrationStatus'='SUSPENDED' THEN 'Suspenso'
     WHEN d->>'continuousEnrollment'='true' THEN 'Fluxo contínuo'
     WHEN registration_start>${now} THEN 'Abre em breve'
     WHEN registration_end<=${now}+INTERVAL '48 hours' THEN 'Últimas 48 horas'
     WHEN d->>'registrationStatus' IN ('OPEN','CLOSING_SOON') THEN 'Inscrições abertas'
     WHEN d->>'registrationStatus'='UPCOMING' THEN 'Abre em breve'
     WHEN d->>'registrationStatus'='WAITLIST' THEN 'Lista de espera'
     ELSE 'Informação a confirmar'
   END status
   FROM visible
   WHERE (d->>'registrationStart' IS NULL OR registration_start IS NOT NULL)
     AND (d->>'registrationEnd' IS NULL OR registration_end IS NOT NULL)
     AND (d->>'workloadHours' IS NULL OR workload_hours BETWEEN 1 AND 10000)
 )`;
}
const selection = Prisma.sql`d AS "publishedData",institution,acronym AS sigla,sphere,source`;
function presentRows(rows: PublishedRow[], now: Date) {
  const courses = rows.flatMap((row) => present(row, now) ?? []);
  if (courses.length !== rows.length)
    logEvent("catalog.invalid_snapshot", { skipped: rows.length - courses.length });
  return courses;
}
export function catalogStatements(
  input = new URLSearchParams(),
  now = new Date(),
) {
  const query = parseQuery(input),
    { params } = query,
    conditions: Prisma.Sql[] = [
      Prisma.sql`status NOT IN ('Encerrado','Suspenso')`,
    ];
  const accents = "áàâãäéèêëíìîïóòôõöúùûüç",
    plain = "aaaaaeeeeiiiiooooouuuuc";
  for (const word of searchWords(query.q))
    conditions.push(
      Prisma.sql`strpos(translate(lower(concat(d->>'title',' ',d->>'summary',' ',d->>'knowledgeArea',' ',institution,' ',acronym)),${accents},${plain}),translate(${word},${accents},${plain}))>0`,
    );
  for (const [key, expression] of Object.entries(expressions)) {
    const options = params.getAll(key);
    if (options.length)
      conditions.push(Prisma.sql`${expression} IN (${Prisma.join(options)})`);
  }
  if (params.has("status")) {
    const statuses = params
      .getAll("status")
      .flatMap((value) =>
        value === "Inscrições abertas"
          ? ["Inscrições abertas", "Fluxo contínuo", "Últimas 48 horas"]
          : [value],
      );
    conditions.push(Prisma.sql`status IN (${Prisma.join(statuses)})`);
  }
  // Prazo nos próximos 7 dias em inscrição que já está aberta.
  const closing = Prisma.sql`(status IN ('Inscrições abertas','Últimas 48 horas') AND registration_end <= ${now}::timestamptz+INTERVAL '7 days')`;
  if (params.has("closing")) conditions.push(closing);
  if (params.has("certificate"))
    conditions.push(Prisma.sql`d->>'certificate'='true'`);
  if (params.has("hours"))
    conditions.push(
      Prisma.sql`workload_hours<=${Number(params.get("hours"))}`,
    );
  const where = Prisma.join(conditions, " AND "),
    cte = base(now);
  const order =
    query.sort === "title"
      ? Prisma.sql`d->>'title'`
      : query.sort === "hours"
        ? Prisma.sql`workload_hours NULLS LAST`
        : query.sort === "deadline"
          // Fluxo contínuo não tem prazo, mesmo que a fonte registre uma data.
          ? Prisma.sql`CASE WHEN status IN ('Inscrições abertas','Últimas 48 horas') THEN registration_end END NULLS LAST, CASE WHEN status IN (${openStatuses}) THEN 0 ELSE 1 END, "publishedAt" DESC`
          : Prisma.sql`CASE WHEN status IN (${openStatuses}) THEN 0 ELSE 1 END, "publishedAt" DESC`;
  const counted = { ...expressions, ...countOnly, closing: Prisma.sql`CASE WHEN ${closing} THEN '7' END` };
  const facetExpressions = Object.entries(counted).flatMap(
    ([key, value]) => [Prisma.sql`${key}`, value],
  );
  return {
    page: query.page,
    statements: {
      rows: Prisma.sql`${cte} SELECT ${selection} FROM items WHERE ${where} ORDER BY ${order}, d->>'slug' LIMIT ${pageSize} OFFSET ${(query.page - 1) * pageSize}`,
      facets: Prisma.sql`${cte} SELECT f.key,f.value,count(*) count FROM items CROSS JOIN LATERAL jsonb_each_text(jsonb_build_object(${Prisma.join(facetExpressions)})) f WHERE status NOT IN ('Encerrado','Suspenso') AND f.value IS NOT NULL GROUP BY f.key,f.value ORDER BY f.key,f.value LIMIT 10000`,
      summary: Prisma.sql`${cte} SELECT
          count(*) FILTER (WHERE ${where}) AS total,
          count(*) FILTER (WHERE status IN (${openStatuses})) AS open,
          count(*) FILTER (WHERE d->>'modality'='ONLINE') AS online,
          count(DISTINCT d->>'institutionId') AS institutions
          FROM items WHERE status NOT IN ('Encerrado','Suspenso')`,
    },
  };
}

export async function catalogQuery(
  params = new URLSearchParams(),
  now = new Date(),
) {
  const result = await catalogPage(params, now);
  const last = Math.ceil(result.total / result.pageSize);
  if (!last || result.page <= last) return result;
  const lastPage = new URLSearchParams(params);
  lastPage.set("p", String(last));
  return catalogPage(lastPage, now);
}

async function catalogPage(params: URLSearchParams, now: Date) {
  const { page, statements } = catalogStatements(params, now);
  const db = database();
  const [rows, facets, summary] = await db.$transaction([
    db.$queryRaw<PublishedRow[]>(statements.rows),
    db.$queryRaw<{ key: string; value: string; count: bigint }[]>(statements.facets),
    db.$queryRaw<{ total: bigint; open: bigint; online: bigint; institutions: bigint }[]>(statements.summary),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  return {
    items: presentRows(rows, now),
    total: Number(summary[0].total),
    page,
    pageSize,
    summary: {
      open: Number(summary[0].open),
      online: Number(summary[0].online),
      institutions: Number(summary[0].institutions),
    },
    facets: facets.map((f) => ({ ...f, count: Number(f.count) })),
  };
}
const slugSchema = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(250);
export function detailStatement(slugs: string[], now: Date) {
  return Prisma.sql`${base(now)} SELECT ${selection} FROM items WHERE d->>'slug' IN (${Prisma.join(slugs)})`;
}
export async function publishedBySlugs(input: unknown, now = new Date()) {
  const slugs = Array.from(new Set(z.array(slugSchema).max(100).parse(input)));
  if (!slugs.length) return [];
  const rows = await database().$queryRaw<PublishedRow[]>(
    detailStatement(slugs, now),
  );
  const bySlug = new Map(
    presentRows(rows, now).map((course) => [course.slug, course] as const),
  );
  return slugs.flatMap((slug) => bySlug.get(slug) ?? []);
}
export async function publishedDetail(slug: string, now = new Date()) {
  if (!slugSchema.safeParse(slug).success) return null;
  const [result] = await publishedBySlugs([slug], now);
  return result ?? null;
}
export async function publishedSitemap(now = new Date()) {
  return database().$queryRaw<{ slug: string; publishedAt: Date | null }[]>(
    Prisma.sql`${base(now)} SELECT d->>'slug' AS slug,"publishedAt" FROM items WHERE status NOT IN ('Encerrado','Suspenso') ORDER BY d->>'slug' LIMIT 50000`,
  );
}
const groupKinds = {
  instituicoes: { filter: "sigla", label: "institution" },
  areas: { filter: "area", label: "area" },
} as const;
export type GroupKind = keyof typeof groupKinds;

// Instituições e áreas com curso publicado, inclusive só encerrado: a ficha
// desses cursos também leva a essas páginas.
async function publishedGroupRows(now: Date) {
  return database().$queryRaw<{ sigla: string; institution: string; area: string; available: boolean }[]>(
    Prisma.sql`${base(now)} SELECT acronym AS sigla, institution, d->>'knowledgeArea' AS area, bool_or(status NOT IN ('Encerrado','Suspenso')) AS available FROM items GROUP BY 1,2,3 ORDER BY 1,2,3`,
  );
}
export async function publishedGroup(kind: GroupKind, slug: string, now = new Date()) {
  const { filter, label } = groupKinds[kind];
  const rows = (await publishedGroupRows(now)).filter((row) => slugify(row[filter]) === slug);
  if (!rows.length) return null;
  return {
    title: kind === "areas" ? `Cursos na área de ${rows[0].area}` : rows[0][label],
    path: `/${kind}/${slug}/`,
    filters: [...new Set(rows.map((row) => row[filter]))].map((value): [string, string] => [filter, value]),
  };
}
export async function publishedGroupPaths(now = new Date()) {
  const rows = (await publishedGroupRows(now)).filter((row) => row.available);
  const paths = rows.flatMap((row) => [`instituicoes/${slugify(row.sigla)}/`, `areas/${slugify(row.area)}/`]);
  return [...new Set(paths)];
}
// Compatibility for internal callers established in the foundation.
export async function listPublished(input: unknown, now = new Date()) {
  const data = z
    .object({ q: z.string().optional(), page: z.number().optional() })
    .parse(input);
  const params = new URLSearchParams();
  if (data.q) params.set("q", data.q);
  if (data.page) params.set("p", String(data.page));
  return catalogQuery(params, now);
}
