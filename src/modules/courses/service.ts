import { AppError } from "../../lib/security";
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
  assessment: Prisma.sql`d->>'courseAssessmentType'`,
  mode: Prisma.sql`CASE d->>'modality' WHEN 'ONLINE' THEN 'On-line' WHEN 'IN_PERSON' THEN 'Presencial' ELSE 'Híbrido' END`,
  entry: Prisma.sql`CASE WHEN d->>'lottery'='true' OR d->>'admissionMethod'='LOTTERY' THEN 'Seleção por sorteio' WHEN d->>'admissionMethod'='NONE' AND d->>'admissionAssessment'='false' THEN 'Sem seleção' WHEN d->>'admissionMethod'='FIRST_COME' THEN 'Ordem de inscrição' ELSE 'Informação a confirmar' END`,
};
function base(now: Date) {
  const demo =
    process.env.APP_ENV === "production"
      ? Prisma.sql`AND d->>'demo'='false'`
      : Prisma.empty;
  return Prisma.sql`WITH published AS (SELECT c."publishedData" d,i.name institution,i.acronym,CASE i."publicSphere" WHEN 'FEDERAL' THEN 'Federal' WHEN 'STATE' THEN 'Estadual' ELSE 'Municipal' END sphere,s.name source,c."publishedAt" FROM "Course" c JOIN "Institution" i ON i.id=c."publishedData"->>'institutionId' JOIN "Source" s ON s.id=c."publishedData"->>'sourceId' WHERE c."publishedData" IS NOT NULL AND c."archivedAt" IS NULL),
 visible AS (SELECT * FROM published WHERE d->>'free'='true' ${demo}),
 items AS (SELECT *, CASE WHEN d->>'registrationStatus'='SUSPENDED' THEN 'Suspenso' WHEN d->>'continuousEnrollment'='true' THEN 'Fluxo contínuo' WHEN d->>'registrationStatus'='CLOSED' OR (d->>'registrationEnd')::timestamptz<=${now} THEN 'Encerrado' WHEN (d->>'registrationStart')::timestamptz>${now} THEN 'Abre em breve' WHEN (d->>'registrationEnd')::timestamptz<=${now}+INTERVAL '48 hours' THEN 'Últimas 48 horas' WHEN d->>'registrationStatus' IN ('OPEN','CLOSING_SOON') THEN 'Inscrições abertas' WHEN d->>'registrationStatus'='UPCOMING' THEN 'Abre em breve' WHEN d->>'registrationStatus'='WAITLIST' THEN 'Lista de espera' ELSE 'Informação a confirmar' END status FROM visible)`;
}
const selection = Prisma.sql`d AS "publishedData",institution,acronym AS sigla,sphere,source`;
export async function catalogQuery(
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
    conditions.push(Prisma.sql`(d->>'workloadHours')::int<=${hours}`);
  }
  const where = Prisma.join(conditions, " AND "),
    cte = base(now),
    db = database();
  const order =
    query.sort === "title"
      ? Prisma.sql`d->>'title'`
      : query.sort === "hours"
        ? Prisma.sql`(d->>'workloadHours')::int NULLS LAST`
        : Prisma.sql`"publishedAt" DESC`;
  const facetExpressions = Object.entries(expressions).flatMap(
    ([key, value]) => [Prisma.sql`${key}`, value],
  );
  const [counts, rows, facets, summary] = await db.$transaction(
    [
      db.$queryRaw<{ total: bigint }[]>(
        Prisma.sql`${cte} SELECT count(*) total FROM items WHERE ${where}`,
      ),
      db.$queryRaw<PublishedRow[]>(
        Prisma.sql`${cte} SELECT ${selection} FROM items WHERE ${where} ORDER BY ${order}, d->>'slug' LIMIT 6 OFFSET ${(query.page - 1) * 6}`,
      ),
      db.$queryRaw<{ key: string; value: string; count: bigint }[]>(
        Prisma.sql`${cte} SELECT f.key,f.value,count(*) count FROM items CROSS JOIN LATERAL jsonb_each_text(jsonb_build_object(${Prisma.join(facetExpressions)})) f WHERE status NOT IN ('Encerrado','Suspenso') AND f.value IS NOT NULL GROUP BY f.key,f.value ORDER BY f.key,f.value LIMIT 500`,
      ),
      db.$queryRaw<{ open: bigint; online: bigint; institutions: bigint }[]>(
        Prisma.sql`${cte} SELECT
          count(*) FILTER (WHERE status IN ('Inscrições abertas','Fluxo contínuo','Últimas 48 horas')) AS open,
          count(*) FILTER (WHERE d->>'modality'='ONLINE') AS online,
          count(DISTINCT d->>'institutionId') AS institutions
          FROM items WHERE status NOT IN ('Encerrado','Suspenso')`,
      ),
    ],
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
  return {
    items: rows.map((row) => present(row, now)),
    total: Number(counts[0].total),
    page: query.page,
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
export async function publishedBySlugs(input: unknown, now = new Date()) {
  const slugs = Array.from(new Set(z.array(slugSchema).max(100).parse(input)));
  if (!slugs.length) return [];
  const rows = await database().$queryRaw<PublishedRow[]>(
    Prisma.sql`${base(now)} SELECT ${selection} FROM items WHERE d->>'slug' IN (${Prisma.join(slugs)})`,
  );
  const bySlug = new Map(
    rows.map((row) => {
      const course = present(row, now);
      return [course.slug, course] as const;
    }),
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
