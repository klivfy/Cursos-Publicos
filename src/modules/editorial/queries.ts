import { database } from "../../lib/database";
import { z } from "zod";
export async function overview() {
  const db = database();
  const [published, review, outdated, failed, reports, duplicates, last] =
    await Promise.all([
      db.course.count({
        where: { publishedAt: { not: null }, archivedAt: null },
      }),
      db.course.count({ where: { editorialStatus: "IN_REVIEW" } }),
      db.course.count({ where: { editorialStatus: "OUTDATED" } }),
      db.source.count({ where: { lastErrorMessage: { not: null } } }),
      db.userReport.count({ where: { status: "NEW" } }),
      db.duplicateCandidate.count({ where: { status: "PENDING" } }),
      db.importRun.findFirst({ orderBy: { startedAt: "desc" } }),
    ]);
  return { published, review, outdated, failed, reports, duplicates, last };
}
export async function editorialCourses(
  query: string,
  status: string,
  page = 1,
) {
  const q = z.string().max(100).parse(query);
  const p = z.number().int().min(1).max(1000).parse(page);
  const state = z
    .enum([
      "",
      "IMPORTED",
      "IN_REVIEW",
      "APPROVED",
      "PUBLISHED",
      "OUTDATED",
      "REJECTED",
      "ARCHIVED",
    ])
    .parse(status);
  return database().course.findMany({
    where: {
      title: { contains: q, mode: "insensitive" },
      ...(state ? { editorialStatus: state } : {}),
    },
    include: { institution: true },
    orderBy: { updatedAt: "desc" },
    take: 30,
    skip: (p - 1) * 30,
  });
}
export async function editorialDetail(id: string) {
  const db = database();
  const course = await db.course.findUniqueOrThrow({
    where: { id },
    include: {
      institution: true,
      source: true,
      changes: { orderBy: { createdAt: "desc" }, take: 40 },
    },
  });
  const raw = await db.rawSourceRecord.findMany({
    where: { sourceId: course.sourceId, externalId: course.externalId },
    orderBy: { fetchedAt: "desc" },
    take: 5,
  });
  return { course, raw };
}
