import { parseArgs } from "node:util";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { database } from "../src/lib/database";
import { catalogStatements, detailStatement } from "../src/modules/courses/service";
import { editorialCourses, overview } from "../src/modules/editorial/queries";

const { values } = parseArgs({
  options: {
    slug: { type: "string" }, query: { type: "string", default: "" }, source: { type: "string" },
  },
});
const url = new URL(process.env.DATABASE_URL || "postgresql://localhost/invalid");
if (process.env.APP_ENV !== "test" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    !/^[a-z][a-z0-9_]*_test$/.test(url.pathname.slice(1)))
  throw Error("Use APP_ENV=test e um banco local com sufixo _test.");
const slug = z.string().regex(/^[a-z0-9-]{1,250}$/).parse(values.slug);
const key = z.string().min(1).max(100).parse(values.source);

type Plan = {
  "Node Type": string; "Index Name"?: string; "Relation Name"?: string;
  "Actual Rows": number; "Plan Rows": number; "Actual Loops": number; "Rows Removed by Filter"?: number;
  "Shared Hit Blocks": number; "Shared Read Blocks": number; Plans?: Plan[];
};
type ExplainRow = { "QUERY PLAN": [{ Plan: Plan; "Planning Time": number; "Execution Time": number }] };

function outline(plan: Plan): object {
  return {
    node: plan["Node Type"], relation: plan["Relation Name"], index: plan["Index Name"],
    estimatedRows: plan["Plan Rows"], rows: plan["Actual Rows"], loops: plan["Actual Loops"],
    removedByFilter: plan["Rows Removed by Filter"], children: plan.Plans?.map(outline),
  };
}

const db = database();
try {
  const source = await db.source.findUniqueOrThrow({ where: { key }, select: { id: true, institutionId: true } });
  const scope = { fonte: source.id, instituicao: source.institutionId ?? undefined };
  const filters = new URLSearchParams();
  if (values.query) filters.set("q", values.query);
  const now = new Date();
  const { statements } = catalogStatements(filters, now);
  const measurements = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await tx.$executeRaw`SET LOCAL statement_timeout = '5s'`;
    const queries = {
      catalogPage: statements.rows, catalogFacets: statements.facets, catalogSummary: statements.summary,
      detail: detailStatement([slug], now),
      queueCandidates: Prisma.sql`SELECT id, "sourceId", "institutionId", "editorialStatus", certificate, "certificateFree"
        FROM "Course" WHERE NOT demo AND "sourceId" = ${source.id}
        ${source.institutionId ? Prisma.sql`AND "institutionId" = ${source.institutionId}` : Prisma.empty}
        AND "editorialStatus" IN ('IMPORTED','IN_REVIEW','APPROVED','OUTDATED') ORDER BY id LIMIT 250`,
      auditPage: Prisma.sql`SELECT id, action, "entityType", "entityId", "createdAt" FROM "AuditEvent"
        WHERE "entityType" = 'Course' ORDER BY "createdAt" DESC, id DESC LIMIT 30`,
    };
    const results = [];
    for (const [name, query] of Object.entries(queries)) {
      const [row] = await tx.$queryRaw<ExplainRow[]>`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${query}`;
      const [details] = row["QUERY PLAN"];
      results.push({
        name, planningMs: details["Planning Time"], executionMs: details["Execution Time"],
        sharedHitBlocks: details.Plan["Shared Hit Blocks"], sharedReadBlocks: details.Plan["Shared Read Blocks"],
        plan: outline(details.Plan),
      });
    }
    return results;
  }, { timeout: 30000 });
  const dashboardStarted = performance.now();
  const dashboard = await overview(scope);
  const dashboardMs = Math.round(performance.now() - dashboardStarted);
  const queueStarted = performance.now();
  const queue = await editorialCourses(scope, "", undefined, false, "todos", 1);
  const queueMs = Math.round(performance.now() - queueStarted);
  const [courses, auditEvents] = await Promise.all([db.course.count(), db.auditEvent.count()]);
  console.log(JSON.stringify({ courses, auditEvents, dashboardMs, queueMs, review: dashboard.review, blocked: queue.total, measurements }, null, 2));
} finally {
  await db.$disconnect();
}
