import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { isSchedulable, sourceConnector } from "../../connectors/registry";
import { database } from "../../lib/database";
import { AppError, logEvent } from "../../lib/security";
import { importSource } from "./service";
import { nextCollection, type CollectionOutcome } from "./schedule-policy";

const leaseMs = 90_000;

function dueAt(now: Date): Prisma.SourceWhereInput {
  return {
    active: true, collectionAllowed: true, publicAccessConfirmed: true,
    type: { not: "MANUAL" },
    AND: [
      { OR: [{ nextRunAt: null }, { nextRunAt: { lte: now } }] },
      { OR: [{ collectionLeaseUntil: null }, { collectionLeaseUntil: { lte: now } }] },
    ],
  };
}

export async function runDueCollection(resolveConnector = sourceConnector) {
  if (process.env.COLLECTION_WORKER_ENABLED !== "true") return { outcome: "disabled" as const };
  const db = database();
  const now = new Date();
  const candidates = await db.source.findMany({
    where: dueAt(now),
    orderBy: [{ nextRunAt: { sort: "asc", nulls: "first" } }, { id: "asc" }],
  });
  for (const source of candidates) {
    const connector = resolveConnector(source);
    if (!isSchedulable(source, connector)) continue;
    const worker = await db.administrativeUser.findUnique({
      where: { email: process.env.COLLECTION_WORKER_EMAIL ?? "" },
      select: { id: true, active: true, role: true },
    });
    if (!worker?.active || worker.role !== "ADMIN")
      throw new AppError(503, "Configure um administrador ativo para o executor de coletas.");
    const leaseId = randomUUID();
    const claim = await db.source.updateMany({
      where: { id: source.id, ...dueAt(now) },
      data: { collectionLeaseId: leaseId, collectionLeaseUntil: new Date(now.getTime() + leaseMs) },
    });
    if (!claim.count) continue;
    if (source.collectionLeaseUntil)
      logEvent("collection_lease_recovered", { source: source.key });

    let outcome: CollectionOutcome;
    let runId: string | undefined;
    let finished: Date;
    try {
      const run = await importSource(worker.id, source.key, false, connector, { leaseId });
      runId = run.id;
      outcome = run.status === "SUCCEEDED" ? "succeeded" :
        run.status === "PARTIALLY_SUCCEEDED" ? "partial" : "failed";
      finished = run.finishedAt ?? new Date();
    } catch (error) {
      outcome = error instanceof AppError && error.status === 409 ? "deferred" : "failed";
      finished = new Date();
    }
    const failed = outcome === "partial" || outcome === "failed";
    const schedule = nextCollection(outcome, source, finished);
    if (!runId) {
      await db.source.updateMany({
        where: { id: source.id, collectionLeaseId: leaseId },
        data: {
          ...schedule,
          ...(failed && { lastErrorAt: finished, lastErrorMessage: "A coleta agendada não foi concluída." }),
        },
      });
    }
    logEvent(failed ? "collection_attention" : "collection_tick", {
      source: source.key, outcome, consecutiveFailures: schedule.collectionFailures,
      nextRunAt: schedule.nextRunAt.toISOString(), runId: runId ?? "",
    });
    return {
      outcome, source: source.key, runId, consecutiveFailures: schedule.collectionFailures,
      nextRunAt: schedule.nextRunAt,
    };
  }
  return { outcome: "idle" as const };
}
