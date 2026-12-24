import { AppError, logEvent } from "../../lib/security";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { database } from "../../lib/database";
import { present, type PublishedRow } from "./presentation";
const allowed = new Set([
  "q",
  "p",
  "sort",
  "view",
  "status",
  "entry",
  "mode",
  "area",
  "sigla",
  "sphere",
  "uf",
  "city",
  "hours",
  "certificate",
  "assessment",
  "education",
]);
const values = z.array(z.string().max(150)).max(12);
export function parseQuery(params: URLSearchParams) {
  for (const key of params.keys())
    if (!allowed.has(key)) throw new AppError(400, "Filtro desconhecido");
  for (const key of allowed) values.parse(params.getAll(key));
  return {
    q: z
      .string()
      .max(100)
      .parse(params.get("q") || ""),
    page: z.coerce
      .number()
      .int()
      .min(1)
      .max(1000)
      .parse(params.get("p") || 1),
    sort: z.enum(["", "title", "hours"]).parse(params.get("sort") || ""),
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
  params = new URLSearchParams(),
  now = new Date(),
) {
  const query = parseQuery(params),
    conditions: Prisma.Sql[] = [
      Prisma.sql`status NOT IN ('Encerrado','Suspenso')`,
    ];
  if (query.q)
    conditions.push(
      Prisma.sql`strpos(translate(lower(concat(d->>'title',' ',d->>'knowledgeArea',' ',institution,' ',acronym)),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc'),translate(lower(${query.q}),'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc'))>0`,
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
  if (params.has("certificate"))
    conditions.push(Prisma.sql`d->>'certificate'='true'`);
  if (params.has("hours")) {
    const hours = z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .parse(params.get("hours"));
    conditions.push(Prisma.sql`workload_hours<=${hours}`);
  }
  const where = Prisma.join(conditions, " AND "),
    cte = base(now);
  const order =
    query.sort === "title"
      ? Prisma.sql`d->>'title'`
      : query.sort === "hours"
        ? Prisma.sql`workload_hours NULLS LAST`
        : Prisma.sql`"publishedAt" DESC`;
  const facetExpressions = Object.entries(expressions).flatMap(
    ([key, value]) => [Prisma.sql`${key}`, value],
  );
  return {
    page: query.page,
    statements: {
      rows: Prisma.sql`${cte} SELECT ${selection} FROM items WHERE ${where} ORDER BY ${order}, d->>'slug' LIMIT 6 OFFSET ${(query.page - 1) * 6}`,
      facets: Prisma.sql`${cte} SELECT f.key,f.value,count(*) count FROM items CROSS JOIN LATERAL jsonb_each_text(jsonb_build_object(${Prisma.join(facetExpressions)})) f WHERE status NOT IN ('Encerrado','Suspenso') AND f.value IS NOT NULL GROUP BY f.key,f.value ORDER BY f.key,f.value LIMIT 500`,
      summary: Prisma.sql`${cte} SELECT
          count(*) FILTER (WHERE ${where}) AS total,
          count(*) FILTER (WHERE status IN ('Inscrições abertas','Fluxo contínuo','Últimas 48 horas')) AS open,
          count(*) FILTER (WHERE d->>'modality'='ONLINE') AS online,
          count(DISTINCT d->>'institutionId') AS institutions
          FROM items WHERE status NOT IN ('Encerrado','Suspenso')`,
    },
  };
}

export async function catalogQuery(params = new URLSearchParams(), now = new Date()) {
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
    pageSize: 6,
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
