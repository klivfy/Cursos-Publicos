import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { reportCategories } from "../../../public/js/report-categories";
import { database } from "../../lib/database";
import { reportTextDue } from "../privacy/retention";
import { reportStatusLabels } from "../editorial/labels";
import { adminPage, adminPageSize, editorialScope, filterValue, scopeCourses } from "../editorial/scope";

const pending = ["NEW", "IN_REVIEW"];
const day = z.iso.date();

export function reportFilters(params: Record<string, unknown>, canReviewRetention = false) {
  const status = filterValue(params.status);
  const category = filterValue(params.categoria);
  const from = filterValue(params.inicio, 11);
  const until = filterValue(params.fim, 11);
  return {
    scope: editorialScope(params),
    retention: canReviewRetention && params.retencao === "1",
    reference: filterValue(params.referencia),
    course: filterValue(params.curso),
    status: Object.hasOwn(reportStatusLabels, status) ? status : "",
    category: Object.hasOwn(reportCategories, category) ? category : "",
    from, until,
    valid: (!from || day.safeParse(from).success) && (!until || day.safeParse(until).success) &&
      (!from || !until || from <= until),
    page: adminPage(params.p),
  };
}

function startOfDay(value: string, offset = 0) {
  const time = new Date(value + "T00:00:00-03:00");
  time.setUTCDate(time.getUTCDate() + offset);
  return time;
}

const listSelect = {
  id: true, category: true, status: true, createdAt: true, reviewedAt: true,
  course: { select: { title: true, source: { select: { name: true } } } },
} as const satisfies Prisma.UserReportSelect;

export async function reportQueue(filters: ReturnType<typeof reportFilters>) {
  const counts = { NEW: 0, IN_REVIEW: 0, RESOLVED: 0, DISMISSED: 0 };
  if (!filters.valid) return { rows: [], total: 0, counts };
  const where: Prisma.UserReportWhereInput = {
    AND: filters.retention ? [reportTextDue()] : undefined,
    id: filters.reference || undefined,
    category: filters.category || undefined,
    createdAt: {
      gte: filters.from ? startOfDay(filters.from) : undefined,
      lt: filters.until ? startOfDay(filters.until, 1) : undefined,
    },
    course: {
      ...scopeCourses(filters.scope),
      ...(filters.course && { OR: [
        { id: filters.course }, { slug: filters.course },
        { title: { contains: filters.course, mode: "insensitive" } },
      ] }),
    },
  };
  return database().$transaction(async (tx) => {
    const groups = await tx.userReport.groupBy({ by: ["status"], where, _count: { _all: true } });
    for (const group of groups) {
      if (Object.hasOwn(counts, group.status))
        counts[group.status as keyof typeof counts] = group._count._all;
    }
    const rows = (filter: Prisma.UserReportWhereInput, skip: number, take: number, direction: "asc" | "desc") =>
      tx.userReport.findMany({
        where: { ...where, ...filter }, select: listSelect, skip, take,
        orderBy: [{ createdAt: direction }, { id: direction }],
      });
    const offset = (filters.page - 1) * adminPageSize;
    if (filters.status) return {
      rows: await rows({ status: filters.status }, offset, adminPageSize, pending.includes(filters.status) ? "asc" : "desc"),
      total: counts[filters.status as keyof typeof counts],
      counts,
    };
    const pendingTotal = counts.NEW + counts.IN_REVIEW;
    const open = offset < pendingTotal
      ? await rows({ status: { in: pending } }, offset, adminPageSize, "asc") : [];
    const closed = open.length < adminPageSize
      ? await rows({ status: { notIn: pending } }, Math.max(0, offset - pendingTotal), adminPageSize - open.length, "desc")
      : [];
    return { rows: [...open, ...closed], total: groups.reduce((sum, group) => sum + group._count._all, 0), counts };
  }, { isolationLevel: "RepeatableRead" });
}

export async function reportDetail(id: string) {
  return database().$transaction(async (tx) => {
    const report = await tx.userReport.findUnique({
      where: { id },
      include: { course: { include: {
        source: { select: { name: true, baseUrl: true } },
        institution: { select: { name: true } },
      } } },
    });
    if (!report) return null;
    const events = await tx.auditEvent.findMany({
      where: { entityId: id, entityType: "UserReport", action: { in: ["REPORT_RESOLVED", "REPORT_TEXT_REDACTED"] } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const actors = await tx.administrativeUser.findMany({
      where: { id: { in: [...new Set([report.reviewedByUserId, ...events.map((event) => event.actorUserId)]
        .filter((actor): actor is string => !!actor))] } },
      select: { id: true, name: true },
    });
    return { report, events, actors: new Map(actors.map((actor) => [actor.id, actor.name])) };
  }, { isolationLevel: "RepeatableRead" });
}
