import type { Prisma } from "@prisma/client";
import { publicationIssues, type PublicationField } from "../courses/rules";

const workStates = ["IMPORTED", "IN_REVIEW", "APPROVED", "OUTDATED"] as const;
const inactive = ["ARCHIVED", "REJECTED"] as const;
export const unresolvedDuplicate: Prisma.DuplicateCandidateWhereInput = {
  status: { in: ["PENDING", "CONFIRMED"] },
  firstCourse: { editorialStatus: { notIn: [...inactive] } },
  secondCourse: { editorialStatus: { notIn: [...inactive] } },
};

const categories = {
  gratuidade: ["free"],
  certificado: ["certificate", "certificateFree", "certificateFee"],
  ingresso: ["admissionMethod", "lottery"],
  evidencia: ["officialUrl", "evidenceExcerpt", "verifiedAt"],
  dados: ["title", "slug", "workloadHours", "institutionId", "sourceId", "modality", "registrationDates", "courseDates"],
  duplicata: ["duplicate"],
} satisfies Record<string, (PublicationField | "duplicate")[]>;
export const blockerLabels = {
  todos: "Qualquer bloqueio",
  gratuidade: "Gratuidade do curso",
  certificado: "Certificado",
  ingresso: "Forma de ingresso",
  evidencia: "Fonte e evidências",
  dados: "Dados da oferta",
  duplicata: "Duplicata",
};
type Blocker = keyof typeof blockerLabels;

export function blockerFilter(value: string): Blocker | undefined {
  return Object.keys(blockerLabels).find((key) => key === value) as Blocker | undefined;
}

export const courseListSelect = {
  id: true, title: true, demo: true, editorialStatus: true, publishedAt: true, archivedAt: true,
  institution: { select: { name: true } }, source: { select: { name: true } },
} satisfies Prisma.CourseSelect;

export const workSelect = {
  ...courseListSelect,
  slug: true, free: true, officialUrl: true, institutionId: true, workloadHours: true, modality: true,
  admissionMethod: true, admissionAssessment: true, lottery: true, certificate: true, certificateFree: true,
  evidenceExcerpt: true, verifiedAt: true, sourceId: true, registrationStart: true, registrationEnd: true,
  courseStart: true, courseEnd: true,
  duplicatesFirst: { where: unresolvedDuplicate, select: { id: true }, take: 1 },
  duplicatesSecond: { where: unresolvedDuplicate, select: { id: true }, take: 1 },
} satisfies Prisma.CourseSelect;
type WorkCourse = Prisma.CourseGetPayload<{ select: typeof workSelect }>;
type ListedCourse = Prisma.CourseGetPayload<{ select: typeof courseListSelect }>;

/** Só rascunhos em trabalho têm bloqueios a resolver. */
export function inWorkQueue(course: { demo: boolean; editorialStatus: string }) {
  return !course.demo && (workStates as readonly string[]).includes(course.editorialStatus);
}

export function workIssues(course: WorkCourse, now: Date) {
  const issues: { field: PublicationField | "duplicate"; message: string }[] =
    publicationIssues(course, { requireApproval: false, now });
  if (course.duplicatesFirst.length || course.duplicatesSecond.length)
    issues.push({ field: "duplicate", message: "Resolva a duplicata antes da operação em massa." });
  return issues;
}

export function listedCourse(course: ListedCourse, issues: string[] | null) {
  return {
    id: course.id, title: course.title, demo: course.demo, editorialStatus: course.editorialStatus,
    publishedAt: course.publishedAt, archivedAt: course.archivedAt,
    institution: course.institution, source: course.source, issues,
  };
}

export async function blockedCourses(
  tx: Prisma.TransactionClient, where: Prisma.CourseWhereInput, blocker: Blocker, offset = 0, take = 0,
) {
  const read = (after: string | undefined) => tx.course.findMany({
    where: { AND: [where, { demo: false, editorialStatus: { in: [...workStates] }, id: after ? { gt: after } : undefined }] },
    select: workSelect,
    orderBy: { id: "asc" },
    take: 250,
  });
  const rows: ReturnType<typeof listedCourse>[] = [];
  const accepted = blocker === "todos" ? undefined : new Set<PublicationField | "duplicate">(categories[blocker]);
  const now = new Date();
  let after: string | undefined;
  let total = 0;
  for (;;) {
    const chunk = await read(after);
    for (const course of chunk) {
      const issues = workIssues(course, now);
      if (!issues.some(({ field }) => !accepted || accepted.has(field))) continue;
      if (total >= offset && rows.length < take)
        rows.push(listedCourse(course, issues.map(({ message }) => message)));
      total++;
    }
    if (chunk.length < 250) break;
    after = chunk[chunk.length - 1].id;
  }
  return { total, rows };
}
