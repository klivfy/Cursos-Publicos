import type { EditorialStatus, Prisma } from "@prisma/client";
import { database } from "../../lib/database";
import { adminPageSize, scopeCourses, scopeDuplicates, scopeReports, scopeSources, type EditorialScope } from "./scope";
import { blockedCourses, blockerFilter, courseListSelect } from "./queue";

const publishedCourse = { publishedAt: { not: null }, archivedAt: null } satisfies Prisma.CourseWhereInput;
export const failedSource = { lastErrorMessage: { not: null } } satisfies Prisma.SourceWhereInput;

const snapshot = { isolationLevel: "RepeatableRead", timeout: 15000 } as const;

export async function overview(scope: EditorialScope) {
  return database().$transaction(async (tx) => {
    const courses = scopeCourses(scope);
    const sources = scopeSources(scope);
    const [published, review, outdated, failed, reports, duplicates, last, blocked] = await Promise.all([
      tx.course.count({ where: { ...courses, ...publishedCourse } }),
      tx.course.count({ where: { ...courses, editorialStatus: "IN_REVIEW" } }),
      tx.course.count({ where: { ...courses, editorialStatus: "OUTDATED" } }),
      tx.source.count({ where: { ...sources, ...failedSource } }),
      tx.userReport.count({ where: { ...scopeReports(scope), status: "NEW" } }),
      tx.duplicateCandidate.count({ where: { ...scopeDuplicates(scope), status: "PENDING" } }),
      tx.importRun.findFirst({ where: { source: sources }, orderBy: [{ startedAt: "desc" }, { id: "desc" }], select: { status: true, startedAt: true } }),
      blockedCourses(tx, courses, "todos"),
    ]);
    return { published, review, outdated, failed, reports, duplicates, last, blocked: blocked.total };
  }, snapshot);
}

export async function editorialCourses(scope: EditorialScope, q: string, status: EditorialStatus | undefined, published: boolean, blocker: string | undefined, page: number, missing = false) {
  const where: Prisma.CourseWhereInput = {
    ...scopeCourses(scope),
    ...(q && { title: { contains: q, mode: "insensitive" } }),
    ...(status && { editorialStatus: status }),
    ...((published || missing) && publishedCourse),
    ...(missing && { missedCompleteCollections: { gte: 2 } }),
  };
  const offset = (page - 1) * adminPageSize;
  return database().$transaction(async (tx) => {
    const block = blocker && blockerFilter(blocker);
    if (block) return blockedCourses(tx, where, block, offset, adminPageSize);

    const [total, items] = await Promise.all([
      tx.course.count({ where }),
      tx.course.findMany({
        where, select: courseListSelect, orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        take: adminPageSize, skip: offset,
      }),
    ]);
    return { total, rows: items.map((row) => ({ ...row, issues: [] as string[] })) };
  }, snapshot);
}
export async function editorialDetail(id: string) {
  const db = database();
  const course = await db.course.findUniqueOrThrow({
    where: { id },
    include: {
      institution: true,
      offeringInstitution: { select: { name: true } },
      certifyingInstitution: { select: { name: true } },
      source: true,
      changes: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 40 },
    },
  });
  const raw = await db.rawSourceRecord.findMany({
    where: { sourceId: course.sourceId, externalId: course.externalId },
    orderBy: { fetchedAt: "desc" },
    take: 5,
  });
  const institutions = await db.institution.findMany({
    where: {
      OR: [
        { active: true },
        { id: { in: [course.offeringInstitutionId, course.certifyingInstitutionId].filter((id): id is string => id !== null) } },
      ],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return { course, raw, institutions };
}
