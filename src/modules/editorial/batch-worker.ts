import { Prisma, type Course, type EditorialBatch, type EditorialBatchItem } from "@prisma/client";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError, logEvent, token } from "../../lib/security";
import { recordAudit } from "../audit/service";
import { batchEditor, candidateIssues, duplicateBlockers, editorialStates, lockBatch, stopBatch } from "./batches";
import { transitionInTransaction } from "./service";

const leaseMs = 60_000;
const maxAttempts = 3;
export const batchSegmentSize = 25;
export const batchFunctionDurationSeconds = 30;
export const batchWorkBudgetMs = 15_000;
const transactionBudget = { maxWait: 1000, timeout: 3000 };

function editorialTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
  return database().$transaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL statement_timeout = '2500ms'`;
    return work(tx);
  }, transactionBudget);
}
export async function checkBatchWorker() {
  await editorialTransaction(async (tx) => {
    await tx.editorialBatch.findFirst({ select: { id: true } });
    await tx.editorialBatchItem.findFirst({ select: { courseId: true } });
  });
}

const revoked = "O responsável perdeu a permissão para executar este lote.";

function precedingState(course: Course) {
  return {
    editorialStatus: course.editorialStatus,
    publishedData: course.publishedData,
    publishedAt: course.publishedAt?.toISOString() ?? null,
    archivedAt: course.archivedAt?.toISOString() ?? null,
  };
}

const restoreSchema = z.object({
  editorialStatus: z.enum(editorialStates),
  publishedData: z.json(),
  publishedAt: z.iso.datetime().nullable(),
  archivedAt: z.iso.datetime().nullable(),
}).strict();

async function restoreCourse(
  tx: Prisma.TransactionClient,
  batch: EditorialBatch,
  item: EditorialBatchItem,
  course: Course,
) {
  const restored = restoreSchema.parse(item.previousState);
  const version = item.expectedVersion + 1;
  const changed = await tx.course.updateMany({
    where: { id: course.id, version: item.expectedVersion },
    data: {
      editorialStatus: restored.editorialStatus,
      publishedData: restored.publishedData === null ? Prisma.DbNull : restored.publishedData,
      publishedAt: restored.publishedAt ? new Date(restored.publishedAt) : null,
      archivedAt: restored.archivedAt ? new Date(restored.archivedAt) : null,
      automaticPublicationPaused: true,
      version: { increment: 1 },
    },
  });
  if (!changed.count) throw new AppError(409, "O curso mudou depois do lote original.");
  await tx.courseChange.create({
    data: {
      courseId: course.id,
      changedByUserId: batch.requestedById,
      origin: "EDITORIAL",
      changeType: "batch-revert",
      beforeData: { ...precedingState(course), version: course.version },
      afterData: { ...restored, version },
      reason: batch.reason!,
    },
  });
  await recordAudit(tx, {
    actorUserId: batch.requestedById, action: "EDITORIAL_BATCH_ITEM_REVERTED",
    entityType: "Course", entityId: course.id,
    metadata: { batchId: batch.id, originalBatchId: batch.originalBatchId, version },
  });
  return version;
}

async function claimBatch(batchId?: string) {
  const leaseToken = token();
  const now = new Date();
  const [row] = await editorialTransaction((tx) => tx.$queryRaw<{ id: string; availableAt: Date }[]>`
    WITH next_batch AS (
      SELECT id FROM "EditorialBatch"
      WHERE (${batchId ?? null}::text IS NULL OR id = ${batchId ?? null}::text)
        AND ((status = 'QUEUED' AND "availableAt" <= ${now})
          OR (status = 'RUNNING' AND "leaseUntil" <= ${now}))
      ORDER BY "availableAt", id
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE "EditorialBatch" AS batch
    SET status = 'RUNNING', "leaseToken" = ${leaseToken},
        "leaseUntil" = ${new Date(now.getTime() + leaseMs)}
    FROM next_batch
    WHERE batch.id = next_batch.id
    RETURNING batch.id, batch."availableAt"`);
  return row && { ...row, leaseToken };
}

type Lease = NonNullable<Awaited<ReturnType<typeof claimBatch>>>;

async function lockedLease(tx: Prisma.TransactionClient, lease: Lease) {
  const batch = await lockBatch(tx, lease.id);
  return batch.status === "RUNNING" && batch.leaseToken === lease.leaseToken &&
    batch.leaseUntil && batch.leaseUntil > new Date() ? batch : null;
}

type ItemOutcome = "succeeded" | "blocked" | "conflict" | "retried" | "failed";

async function processOne(lease: Lease): Promise<ItemOutcome | null> {
  let courseId: string | undefined;
  try {
    return await editorialTransaction(async (tx) => {
      const batch = await lockedLease(tx, lease);
      if (!batch) return null;
      if (!await batchEditor(tx, batch.requestedById)) {
        await stopBatch(tx, batch.id, revoked);
        return null;
      }
      const item = await tx.editorialBatchItem.findFirst({
        where: { batchId: batch.id, status: "PENDING", availableAt: { lte: new Date() } },
        orderBy: [{ availableAt: "asc" }, { courseId: "asc" }],
      });
      if (!item) return null;
      courseId = item.courseId;
      const course = await tx.course.findUniqueOrThrow({ where: { id: item.courseId } });
      if (course.version !== item.expectedVersion)
        throw new AppError(409, "O curso mudou desde a prévia.");
      const original = precedingState(course);
      let resultVersion: number;
      if (batch.action === "REVERT") {
        resultVersion = await restoreCourse(tx, batch, item, course);
      } else {
        const duplicate = (await duplicateBlockers(tx, [course.id])).has(course.id);
        const issues = candidateIssues(course, batch.action, duplicate);
        if (issues.length) {
          await tx.editorialBatchItem.update({
            where: { batchId_courseId: { batchId: batch.id, courseId } },
            data: { status: "BLOCKED", issues, attempts: { increment: 1 } },
          });
          return "blocked";
        }
        const result = await transitionInTransaction(
          tx, batch.requestedById, course.id, item.expectedVersion,
          batch.action === "APPROVE" ? "approve" : "publish", {}, batch.reason!, batch.id,
        );
        resultVersion = result.version;
      }
      await tx.editorialBatchItem.update({
        where: { batchId_courseId: { batchId: batch.id, courseId } },
        data: {
          status: "SUCCEEDED", resultVersion, previousState: original,
          attempts: { increment: 1 }, issues: [],
        },
      });
      return "succeeded";
    });
  } catch (error) {
    if (!courseId) throw error;
    const id = courseId;
    const controlled = error instanceof AppError;
    const conflict = controlled && error.status === 409;
    const blocked = controlled && error.status === 422;
    if (!controlled) logEvent("editorial_batch_item_error", { batchId: lease.id });
    return editorialTransaction(async (tx) => {
      const batch = await lockedLease(tx, lease);
      if (!batch) return null;
      const item = await tx.editorialBatchItem.findUniqueOrThrow({
        where: { batchId_courseId: { batchId: batch.id, courseId: id } },
      });
      if (item.status !== "PENDING") return null;
      const attempts = item.attempts + 1;
      const retry = !controlled && attempts < maxAttempts;
      await tx.editorialBatchItem.update({
        where: { batchId_courseId: { batchId: batch.id, courseId: id } },
        data: {
          attempts,
          status: retry ? "PENDING" : conflict ? "CONFLICT" : blocked ? "BLOCKED" : "FAILED",
          ...(retry && { availableAt: new Date(Date.now() + 1000 * 2 ** attempts) }),
          issues: [{
            field: conflict ? "version" : "execution",
            message: controlled ? error.message : retry
              ? "Falha na execução. Nova tentativa agendada."
              : "Limite de tentativas atingido.",
          }],
        },
      });
      return retry ? "retried" : conflict ? "conflict" : blocked ? "blocked" : "failed";
    });
  }
}

async function releaseBatch(lease: Lease) {
  return editorialTransaction(async (tx) => {
    const batch = await lockedLease(tx, lease);
    if (!batch) return "interrupted" as const;
    const pending = await tx.editorialBatchItem.findFirst({
      where: { batchId: batch.id, status: "PENDING" },
      orderBy: { availableAt: "asc" },
      select: { availableAt: true },
    });
    if (pending) {
      await tx.editorialBatch.update({
        where: { id: batch.id },
        data: { status: "QUEUED", availableAt: pending.availableAt, leaseToken: null, leaseUntil: null },
      });
      return "queued" as const;
    }
    const rows = await tx.editorialBatchItem.groupBy({
      by: ["status"], where: { batchId: batch.id }, _count: { _all: true },
    });
    const success = rows.find((row) => row.status === "SUCCEEDED")?._count._all ?? 0;
    const status = success === 0 ? "FAILED" : rows.length === 1 ? "SUCCEEDED" : "PARTIAL";
    await tx.editorialBatch.update({
      where: { id: batch.id },
      data: { status, finishedAt: new Date(), leaseToken: null, leaseUntil: null },
    });
    await recordAudit(tx, {
      actorUserId: batch.requestedById, action: "EDITORIAL_BATCH_FINISHED",
      entityType: "EditorialBatch", entityId: batch.id, metadata: { status, success, counts: Object.fromEntries(rows.map((row) => [row.status, row._count._all])) },
    });
    return "complete" as const;
  });
}

export async function runBatchSegment(batchId?: string) {
  const start = performance.now();
  const deadline = start + batchWorkBudgetMs;
  const counts: Record<ItemOutcome, number> = { succeeded: 0, blocked: 0, conflict: 0, retried: 0, failed: 0 };
  let processed = 0;
  let lease: Lease | undefined;
  let queueDelayMs = 0;
  let outcome: "error" | "idle" | "interrupted" | "queued" | "complete" = "error";
  try {
    lease = await claimBatch(batchId);
    if (!lease) {
      outcome = "idle";
      return { batchId: null, processed: 0 };
    }
    queueDelayMs = Math.max(0, Date.now() - lease.availableAt.getTime());
    while (processed < batchSegmentSize && performance.now() < deadline) {
      const result = await processOne(lease);
      if (!result) break;
      counts[result]++;
      processed++;
    }
    outcome = await releaseBatch(lease);
    return { batchId: lease.id, processed };
  } finally {
    logEvent("editorial_batch_segment", {
      ...(lease && { batchId: lease.id, queueDelayMs }),
      outcome, processed, durationMs: Math.round(performance.now() - start), ...counts,
    });
  }
}
