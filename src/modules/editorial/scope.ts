import type { Prisma } from "@prisma/client";
import { database } from "../../lib/database";

export type EditorialScope = { instituicao?: string; fonte?: string };

export function filterValue(input: unknown, limit = 100) {
  return typeof input === "string" ? input.trim().slice(0, limit) : "";
}

export function editorialScope(params: Record<string, unknown>): EditorialScope {
  return {
    instituicao: filterValue(params.instituicao, 150) || undefined,
    fonte: filterValue(params.fonte, 150) || undefined,
  };
}

export function scopeCourses(scope: EditorialScope): Prisma.CourseWhereInput {
  return { institutionId: scope.instituicao, sourceId: scope.fonte };
}

export function scopeSources(scope: EditorialScope): Prisma.SourceWhereInput {
  return {
    id: scope.fonte,
    ...(scope.instituicao && {
      OR: [
        { institutionId: scope.instituicao },
        { courses: { some: { institutionId: scope.instituicao } } },
      ],
    }),
  };
}

export function scopeReports(scope: EditorialScope): Prisma.UserReportWhereInput {
  return scope.instituicao || scope.fonte ? { course: scopeCourses(scope) } : {};
}

export function scopeDuplicates(scope: EditorialScope): Prisma.DuplicateCandidateWhereInput {
  if (!scope.instituicao && !scope.fonte) return {};
  const course = scopeCourses(scope);
  return { OR: [{ firstCourse: course }, { secondCourse: course }] };
}

export function editorialScopeOptions() {
  const db = database();
  const select = { id: true, name: true } as const;
  const orderBy = [{ name: "asc" as const }, { id: "asc" as const }];
  return Promise.all([
    db.institution.findMany({ select, orderBy }),
    db.source.findMany({ select, orderBy }),
  ]);
}

export const adminPageSize = 30;

export function adminPage(input: unknown) {
  const page = Number(filterValue(input));
  return Number.isSafeInteger(page) && page > 0 && page <= 10000 ? page : 1;
}

export function adminHref(path: string, params: Record<string, string | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  return query.size ? path + "?" + query : path;
}
