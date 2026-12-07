import { Prisma, type Source } from "@prisma/client";
import type { ConfirmedWithdrawal, SourceSnapshot } from "../../connectors/core";
import { validOfficialUrl } from "../courses/rules";
import { courseJson } from "./automatic";

const withdrawalReasons = {
  REMOVED: "A fonte confirmou a retirada da oferta",
  INVALID: "A fonte confirmou que a oferta é inválida",
  INELIGIBLE: "A fonte confirmou que a oferta saiu dos critérios do catálogo",
};

export function inspectSnapshot(snapshot: SourceSnapshot) {
  const seen = new Set(snapshot.items.map(({ externalId }) => externalId));
  const withdrawals = new Map<string, ConfirmedWithdrawal>();
  const conflicts = new Set<string>();
  let invalidWithdrawals = 0;
  for (const item of snapshot.withdrawals ?? []) {
    if (!item.externalId.trim() || !validOfficialUrl(item.evidenceUrl) ||
      !Object.hasOwn(withdrawalReasons, item.reason)) {
      invalidWithdrawals++;
      continue;
    }
    if (seen.has(item.externalId) || withdrawals.has(item.externalId))
      conflicts.add(item.externalId);
    withdrawals.set(item.externalId, item);
  }
  for (const id of conflicts) {
    seen.delete(id);
    withdrawals.delete(id);
  }
  const problems: string[] = [];
  if (!snapshot.complete) problems.push("A fonte retornou uma coleta parcial.");
  if (!snapshot.items.length && !withdrawals.size) problems.push("A fonte retornou uma coleta vazia.");
  if (invalidWithdrawals) problems.push("Há retiradas sem motivo ou evidência oficial válida.");
  if (conflicts.size) problems.push("A fonte informou dados conflitantes para a mesma oferta.");
  return { seen, withdrawals, conflicts, problems };
}

export async function reconcileSnapshot(
  tx: Prisma.TransactionClient,
  source: Source,
  runId: string,
  now: Date,
  snapshot: ReturnType<typeof inspectSnapshot>,
  fullRun: boolean,
) {
  const visible = {
    sourceId: source.id, archivedAt: null,
    publishedData: { not: Prisma.AnyNull },
  } satisfies Prisma.CourseWhereInput;
  const withdrawals = await tx.course.findMany({
    where: { ...visible, externalId: { in: [...snapshot.withdrawals.keys()] }, automaticPublicationPaused: false },
  });
  let withdrawn = 0;
  for (const course of withdrawals) {
    const evidence = snapshot.withdrawals.get(course.externalId)!;
    const updated = await tx.course.updateMany({
      where: { id: course.id, version: course.version, automaticPublicationPaused: false },
      data: {
        editorialStatus: "ARCHIVED", archivedAt: now, version: { increment: 1 },
        missedCompleteCollections: 0,
      },
    });
    if (!updated.count) continue;
    withdrawn++;
    await tx.courseChange.create({
      data: {
        courseId: course.id, importRunId: runId, origin: "IMPORT",
        changeType: "AUTO_WITHDRAWN", reason: withdrawalReasons[evidence.reason],
        beforeData: course.publishedData as Prisma.InputJsonValue,
        afterData: courseJson({ archivedAt: now, ...evidence, version: course.version + 1 }),
      },
    });
  }
  await tx.course.updateMany({
    where: { ...visible, externalId: { in: [...snapshot.seen] }, missedCompleteCollections: { gt: 0 } },
    data: { missedCompleteCollections: 0 },
  });
  // Uma tentativa adicional no mesmo intervalo não conta como uma segunda ausência.
  const countAbsences = fullRun && snapshot.seen.size > 0 && (
    !source.lastCompleteCollectionAt ||
    now.getTime() >= source.lastCompleteCollectionAt.getTime() + source.collectionFrequency * 1000
  );
  let absent = 0;
  if (countAbsences) {
    const result = await tx.course.updateMany({
      where: {
        ...visible,
        externalId: { notIn: [...snapshot.seen, ...snapshot.withdrawals.keys()] },
      },
      data: { missedCompleteCollections: { increment: 1 } },
    });
    absent = result.count;
  }
  const missingForReview = await tx.course.count({
    where: { ...visible, missedCompleteCollections: { gte: 2 } },
  });
  return { withdrawn, absent, missingForReview, countAbsences };
}
