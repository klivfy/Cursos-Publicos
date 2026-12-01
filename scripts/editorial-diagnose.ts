import { parseArgs } from "node:util";
import { database } from "../src/lib/database";
import { publicationIssues } from "../src/modules/courses/rules";
import { candidateIssues, duplicateBlockers } from "../src/modules/editorial/batches";

const { values } = parseArgs({
  options: {
    institution: { type: "string" },
    source: { type: "string" },
    details: { type: "boolean" },
  },
});
const db = database();
const now = new Date();

try {
  const { candidates, duplicates } = await db.$transaction(async (tx) => {
    const source = values.source
      ? await tx.source.findUniqueOrThrow({ where: { key: values.source }, select: { id: true } })
      : null;
    const candidates = await tx.course.findMany({
      where: {
        demo: false,
        editorialStatus: { in: ["IMPORTED", "IN_REVIEW", "APPROVED", "OUTDATED"] },
        ...(values.institution && { institutionId: values.institution }),
        ...(source && { sourceId: source.id }),
      },
      orderBy: [{ institutionId: "asc" }, { id: "asc" }],
    });
    const duplicates = new Set<string>();
    for (let i = 0; i < candidates.length; i += 1000) {
      const found = await duplicateBlockers(tx, candidates.slice(i, i + 1000).map(({ id }) => id));
      for (const id of found) duplicates.add(id);
    }
    return { candidates, duplicates };
  }, { isolationLevel: "RepeatableRead" });

  const byField: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  let waitingForApproval = 0;
  let readyForPublication = 0;
  const details = candidates.map((course) => {
    const action = course.editorialStatus === "APPROVED" ? "PUBLISH" : "APPROVE";
    const gate = candidateIssues(course, action, duplicates.has(course.id));
    const issues = [
      ...publicationIssues(course, { now, requireApproval: false }),
      ...gate.filter(({ field }) => field === "duplicate" || field === "editorialStatus"),
    ];
    byStatus[course.editorialStatus] = (byStatus[course.editorialStatus] ?? 0) + 1;
    for (const { field } of issues) byField[field] = (byField[field] ?? 0) + 1;
    if (issues.length === 0 && action === "PUBLISH") readyForPublication++;
    if (issues.length === 0 && action === "APPROVE") waitingForApproval++;
    return {
      id: course.id,
      institutionId: course.institutionId,
      slug: course.slug,
      version: course.version,
      status: course.editorialStatus,
      issues,
    };
  });
  console.log(JSON.stringify({
    checkedAt: now.toISOString(),
    institutionId: values.institution ?? null,
    source: values.source ?? null,
    candidates: candidates.length,
    readyForPublication,
    waitingForApproval,
    blockedByCourseData: candidates.length - readyForPublication - waitingForApproval,
    byStatus,
    byField,
    ...(values.details && { courses: details }),
  }, null, 2));
} finally {
  await db.$disconnect();
}
