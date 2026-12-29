import { Prisma, type Course, type EditorialBatch, type EditorialBatchStatus } from "@prisma/client";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError } from "../../lib/security";
import { recordAudit } from "../audit/service";
import { editorialDecisionIssues } from "./service";

import { unresolvedDuplicate } from "./queue";
import { comparePublication, publicationFields } from "./comparison";

const identifier = z.string().trim().min(1).max(150);

export const editorialStates = [
  "IMPORTED", "IN_REVIEW", "APPROVED", "PUBLISHED", "OUTDATED", "REJECTED", "ARCHIVED",
] as const;
const selectionSchema = z.object({
  scope: z.object({
    kind: z.enum(["CATALOG_INSTITUTION", "OFFERER", "CERTIFIER", "PLATFORM"]),
    value: identifier,
  }).strict(),
  sourceId: identifier.optional(),
  q: z.string().trim().max(100).optional(),
  status: z.enum(editorialStates).optional(),
  courseIds: z.array(identifier).min(1).max(250)
    .refine((ids) => ids.length === new Set(ids).size).optional(),
}).strict();
export type BatchSelection = z.infer<typeof selectionSchema>;
export type BatchScope = BatchSelection["scope"];
const previewSchema = z.union([
  z.object({ action: z.enum(["APPROVE", "PUBLISH"]), selection: selectionSchema }).strict(),
  z.object({ action: z.literal("REVERT"), originalBatchId: identifier }).strict(),
]);
const confirmSchema = z.object({
  batchId: identifier,
  confirmed: z.literal(true),
  reason: z.string().trim().min(1).max(500),
}).strict();
const cancelSchema = z.object({ reason: z.string().trim().min(1).max(500) }).strict();
const pageSchema = z.coerce.number().int().min(1).max(1000);
const maxPreviewItems = 2500;
const previewLifetime = 30 * 60_000;
const terminal: EditorialBatchStatus[] = ["SUCCEEDED", "PARTIAL", "FAILED", "CANCELLED"];

export type BatchIssue = { field: string; message: string };

// Em RepeatableRead não se trava a linha: o login atualiza lastLoginAt e a trava
// falharia com 40001. Quem decide o lote roda em ReadCommitted e trava.
export async function batchEditor(tx: Prisma.TransactionClient, id: string, lock = true) {
  const [actor] = await tx.$queryRaw<{ role: "ADMIN" | "EDITOR" }[]>`
    SELECT role FROM "AdministrativeUser"
    WHERE id = ${id} AND active AND role IN ('EDITOR', 'ADMIN')
    ${lock ? Prisma.sql`FOR SHARE` : Prisma.empty}`;
  return actor;
}

async function requireBatchEditor(tx: Prisma.TransactionClient, id: string, lock = true) {
  const actor = await batchEditor(tx, id, lock);
  if (!actor) throw new AppError(403, "Requer editor ou administrador ativo.");
  return actor;
}

export async function lockBatch(tx: Prisma.TransactionClient, id: string) {
  const [row] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "EditorialBatch" WHERE id = ${id} FOR UPDATE`;
  if (!row) throw new AppError(404, "Lote não encontrado.");
  return tx.editorialBatch.findUniqueOrThrow({ where: { id } });
}

function requireBatchAccess(batch: EditorialBatch, id: string, role: "ADMIN" | "EDITOR") {
  if (batch.requestedById !== id && role !== "ADMIN")
    throw new AppError(404, "Lote não encontrado.");
}

function scopedCourses(selection: BatchSelection): Prisma.CourseWhereInput {
  const { scope, sourceId, q, status, courseIds } = selection;
  const byScope: Record<typeof scope.kind, Prisma.CourseWhereInput> = {
    CATALOG_INSTITUTION: { institutionId: scope.value },
    OFFERER: { offeringInstitutionId: scope.value },
    CERTIFIER: { certifyingInstitutionId: scope.value },
    PLATFORM: { source: { platformName: scope.value } },
  };
  return {
    ...byScope[scope.kind],
    demo: false,
    ...(sourceId && { sourceId }),
    ...(q && { title: { contains: q, mode: "insensitive" } }),
    ...(status && { editorialStatus: status }),
    ...(courseIds && { id: { in: courseIds } }),
  };
}

export async function batchFilterOptions(actorId: string) {
  return database().$transaction(async (tx) => {
    await requireBatchEditor(tx, actorId);
    const [institutions, sources] = await Promise.all([
      tx.institution.findMany({
        where: { active: true }, orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      tx.source.findMany({
        where: { OR: [{ active: true, type: { not: "FIXTURE" } }, { courses: { some: { demo: false } } }] },
        orderBy: { name: "asc" },
        select: { id: true, name: true, platformName: true },
      }),
    ]);
    const platforms = [...new Set(sources.flatMap(({ platformName }) => platformName ?? []))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    return { institutions, sources, platforms };
  });
}

export async function listBatchCourses(actorId: string, input: unknown, inputPage: unknown) {
  const selection = selectionSchema.omit({ courseIds: true }).parse(input);
  const page = pageSchema.parse(inputPage);
  const pageSize = 20;
  return database().$transaction(async (tx) => {
    await requireBatchEditor(tx, actorId, false);
    const where = scopedCourses(selection);
    const [total, courses] = await Promise.all([
      tx.course.count({ where }),
      tx.course.findMany({
        where,
        orderBy: [{ title: "asc" }, { id: "asc" }],
        skip: (page - 1) * pageSize, take: pageSize,
        select: {
          id: true, title: true, editorialStatus: true, version: true,
          institution: { select: { name: true } },
          offeringInstitution: { select: { name: true } },
          certifyingInstitution: { select: { name: true } },
          source: { select: { name: true, platformName: true } },
        },
      }),
    ]);
    return { total, page, pageSize, courses, previewLimit: maxPreviewItems };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export async function listEditorialBatches(actorId: string, inputPage: unknown) {
  const page = pageSchema.parse(inputPage);
  const pageSize = 15;
  return database().$transaction(async (tx) => {
    const { role } = await requireBatchEditor(tx, actorId);
    const where = role === "ADMIN" ? {} : { requestedById: actorId };
    const rows = await tx.editorialBatch.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize, take: pageSize + 1,
      select: {
        id: true, action: true, status: true, createdAt: true, expiresAt: true,
        requestedBy: { select: { name: true } }, _count: { select: { items: true } },
      },
    });
    return { page, hasNext: rows.length > pageSize, rows: rows.slice(0, pageSize) };
  });
}

export async function duplicateBlockers(tx: Prisma.TransactionClient, courseIds: string[]) {
  const pairs = await tx.duplicateCandidate.findMany({
    where: {
      ...unresolvedDuplicate,
      OR: [{ firstCourseId: { in: courseIds } }, { secondCourseId: { in: courseIds } }],
    },
    select: { firstCourseId: true, secondCourseId: true },
  });
  return new Set(pairs.flatMap(({ firstCourseId, secondCourseId }) => [firstCourseId, secondCourseId]));
}

export function candidateIssues(course: Course, action: "APPROVE" | "PUBLISH", duplicate: boolean): BatchIssue[] {
  if (course.demo) return [{ field: "demo", message: "Curso de demonstração." }];
  if (course.editorialStatus === "PUBLISHED")
    return [{ field: "alreadyPublished", message: "O curso já está publicado." }];
  if (action === "APPROVE" && course.editorialStatus === "APPROVED")
    return [{ field: "alreadyApproved", message: "O curso já está aprovado." }];
  const issues = editorialDecisionIssues(course, action === "APPROVE" ? "approve" : "publish");
  if (duplicate) issues.push({ field: "duplicate", message: "Resolva a duplicata antes da decisão em massa." });
  return issues;
}

function itemData(course: Pick<Course, "id" | "title" | "slug" | "version">, issues: BatchIssue[]) {
  return {
    courseId: course.id,
    title: course.title,
    slug: course.slug,
    expectedVersion: course.version,
    issues,
    status: issues.length ? "BLOCKED" as const : "PENDING" as const,
  };
}

async function reversalItems(tx: Prisma.TransactionClient, actorId: string, role: "ADMIN" | "EDITOR", originalId: string) {
  const original = await tx.editorialBatch.findUnique({
    where: { id: originalId },
    include: { items: { where: { status: "SUCCEEDED" }, include: { course: { select: { version: true } } } } },
  });
  if (!original) throw new AppError(404, "Lote original não encontrado.");
  requireBatchAccess(original, actorId, role);
  if (!terminal.includes(original.status) || original.action === "REVERT")
    throw new AppError(409, "Escolha um lote de aprovação ou publicação já encerrado.");
  return original.items.map((item) => {
    if (item.resultVersion === null || item.previousState === null)
      throw new AppError(409, "O lote original não tem o estado necessário para restauração.");
    const issues = item.resultVersion === item.course.version ? [] : [
      { field: "version", message: "O curso mudou depois do lote original." },
    ];
    return {
      ...itemData({ id: item.courseId, title: item.title, slug: item.slug, version: item.resultVersion }, issues),
      previousState: item.previousState,
    };
  });
}

export async function previewBatch(actorId: string, input: unknown) {
  const data = previewSchema.parse(input);
  const id = await database().$transaction(async (tx) => {
    const { role } = await requireBatchEditor(tx, actorId, false);
    let items: Omit<Prisma.EditorialBatchItemCreateManyInput, "batchId">[];
    if (data.action === "REVERT") {
      items = await reversalItems(tx, actorId, role, data.originalBatchId);
    } else {
      const courses = await tx.course.findMany({
        where: scopedCourses(data.selection),
        orderBy: { id: "asc" },
        take: maxPreviewItems + 1,
      });
      if (courses.length > maxPreviewItems)
        throw new AppError(422, "Use filtros para selecionar até 2.500 cursos por lote.");
      if (data.selection.courseIds && courses.length !== data.selection.courseIds.length)
        throw new AppError(422, "Há cursos fora do escopo selecionado.");
      const duplicates = await duplicateBlockers(tx, courses.map(({ id }) => id));
      const action = data.action;
      items = courses.map((course) => itemData(course, candidateIssues(course, action, duplicates.has(course.id))));
    }
    if (!items.length) throw new AppError(422, "Nenhum curso encontrado para esta operação.");
    const batch = await tx.editorialBatch.create({
      data: {
        action: data.action,
        requestedById: actorId,
        selection: data.action === "REVERT" ? { originalBatchId: data.originalBatchId } : data.selection,
        ...(data.action === "REVERT" && { originalBatchId: data.originalBatchId }),
        expiresAt: new Date(Date.now() + previewLifetime),
      },
      select: { id: true },
    });
    await tx.editorialBatchItem.createMany({ data: items.map((item) => ({ ...item, batchId: batch.id })) });
    return batch.id;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  return getBatch(actorId, id);
}

export async function confirmBatch(actorId: string, input: unknown) {
  const data = confirmSchema.parse(input);
  return database().$transaction(async (tx) => {
    const batch = await lockBatch(tx, data.batchId);
    await requireBatchEditor(tx, actorId);
    if (batch.requestedById !== actorId)
      throw new AppError(404, "Lote não encontrado.");
    if (batch.confirmedAt && batch.reason === data.reason) return publicBatch(batch);
    if (batch.status !== "PREVIEW" || batch.expiresAt <= new Date())
      throw new AppError(409, "A prévia expirou ou já recebeu uma decisão.");
    const pending = await tx.editorialBatchItem.count({ where: { batchId: batch.id, status: "PENDING" } });
    if (!pending) throw new AppError(422, "A prévia não contém cursos aptos para executar.");
    const current = await tx.editorialBatch.update({
      where: { id: batch.id },
      data: { status: "QUEUED", reason: data.reason, confirmedAt: new Date(), availableAt: new Date() },
    });
    await recordAudit(tx, {
      actorUserId: actorId, action: "EDITORIAL_BATCH_CONFIRMED", entityType: "EditorialBatch", entityId: batch.id,
      metadata: { action: batch.action, pending },
    });
    return publicBatch(current);
  });
}

function publicBatch(batch: EditorialBatch) {
  return {
    id: batch.id,
    action: batch.action,
    status: batch.status,
    selection: batch.selection,
    originalBatchId: batch.originalBatchId,
    requestedById: batch.requestedById,
    reason: batch.reason,
    stopReason: batch.stopReason,
    createdAt: batch.createdAt,
    expiresAt: batch.expiresAt,
    confirmedAt: batch.confirmedAt,
    finishedAt: batch.finishedAt,
  };
}

type ComparisonValue = string | number | boolean | null;
type BatchComparison = {
  state: "FIRST" | "STALE" | "COMPARED";
  differences: { label: string; published: ComparisonValue; draft: ComparisonValue }[];
};

async function previewComparisons(tx: Prisma.TransactionClient, items: { courseId: string; expectedVersion: number }[]) {
  const values = await tx.course.findMany({
    where: { id: { in: items.map(({ courseId }) => courseId) } },
    select: {
      id: true, version: true, publishedData: true, title: true, summary: true, description: true,
      officialUrl: true, free: true, certificate: true, certificateFree: true, modality: true,
      admissionMethod: true, workloadHours: true, languageCode: true,
    },
  });
  const courses = new Map(values.map((course) => [course.id, course]));
  const comparisons = new Map<string, BatchComparison>();
  for (const item of items) {
    const course = courses.get(item.courseId);
    if (!course || course.version !== item.expectedVersion) {
      comparisons.set(item.courseId, { state: "STALE", differences: [] });
      continue;
    }
    const differences = comparePublication(course, publicationFields);
    comparisons.set(item.courseId, differences === null
      ? { state: "FIRST", differences: [] }
      : { state: "COMPARED", differences: differences.map(({ label, published, draft }) => ({ label, published, draft })) });
  }
  return comparisons;
}

async function readBatch(actorId: string, id: string, page: number, pageSize: number, finishedOnly = false) {
  return database().$transaction(async (tx) => {
    const { role } = await requireBatchEditor(tx, actorId, false);
    const batch = await tx.editorialBatch.findUnique({ where: { id: identifier.parse(id) } });
    if (!batch) throw new AppError(404, "Lote não encontrado.");
    requireBatchAccess(batch, actorId, role);
    if (finishedOnly && !terminal.includes(batch.status))
      throw new AppError(409, "A exportação fica disponível quando o lote é encerrado.");
    const totals = await tx.editorialBatchItem.groupBy({ by: ["status"], where: { batchId: id }, _count: { _all: true } });
    const counts = { PENDING: 0, BLOCKED: 0, SUCCEEDED: 0, CONFLICT: 0, FAILED: 0, CANCELLED: 0 };
    for (const row of totals) counts[row.status] = row._count._all;
    const items = await tx.editorialBatchItem.findMany({
      where: { batchId: id },
      orderBy: { courseId: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: { courseId: true, title: true, slug: true, expectedVersion: true, resultVersion: true, status: true, issues: true, attempts: true },
    });
    const [reasons] = await tx.$queryRaw<{ duplicates: number; published: number }[]>`
      SELECT
        (count(*) FILTER (WHERE issues @> '[{"field":"duplicate"}]'::jsonb))::int AS duplicates,
        (count(*) FILTER (WHERE issues @> '[{"field":"alreadyPublished"}]'::jsonb))::int AS published
      FROM "EditorialBatchItem" WHERE "batchId" = ${id}`;
    const comparisons = batch.status === "PREVIEW" && batch.action !== "REVERT"
      ? await previewComparisons(tx, items)
      : null;
    return {
      ...publicBatch(batch),
      page, pageSize,
      items: items.map((item) => ({ ...item, comparison: comparisons?.get(item.courseId) ?? null })),
      total: Object.values(counts).reduce((total, count) => total + count, 0),
      counts, reasons,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export function getBatch(actorId: string, id: string, inputPage: unknown = 1) {
  return readBatch(actorId, id, pageSchema.parse(inputPage), 50);
}

export function exportEditorialBatch(actorId: string, id: string) {
  return readBatch(actorId, id, 1, maxPreviewItems, true);
}

export async function stopBatch(tx: Prisma.TransactionClient, batchId: string, stopReason: string, actorId?: string) {
  await tx.editorialBatchItem.updateMany({
    where: { batchId, status: "PENDING" },
    data: { status: "CANCELLED", issues: [{ field: "batch", message: stopReason }] },
  });
  const batch = await tx.editorialBatch.update({
    where: { id: batchId },
    data: { status: "CANCELLED", stopReason, finishedAt: new Date(), leaseToken: null, leaseUntil: null },
  });
  await recordAudit(tx, {
    actorUserId: actorId, action: "EDITORIAL_BATCH_CANCELLED", entityType: "EditorialBatch", entityId: batch.id,
    metadata: { reason: stopReason },
  });
  return batch;
}

export async function cancelBatch(actorId: string, id: string, input: unknown) {
  const { reason } = cancelSchema.parse(input);
  return database().$transaction(async (tx) => {
    const batch = await lockBatch(tx, identifier.parse(id));
    const { role } = await requireBatchEditor(tx, actorId);
    requireBatchAccess(batch, actorId, role);
    if (batch.status === "CANCELLED") return publicBatch(batch);
    if (terminal.includes(batch.status)) throw new AppError(409, "O lote já foi encerrado.");
    return publicBatch(await stopBatch(tx, batch.id, reason, actorId));
  });
}
