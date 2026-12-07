export type CollectionOutcome = "succeeded" | "partial" | "failed" | "deferred";

export function nextCollection(
  outcome: CollectionOutcome,
  source: { collectionFailures: number; collectionFrequency: number },
  finished: Date,
) {
  const failed = outcome === "partial" || outcome === "failed";
  const failures = failed ? source.collectionFailures + 1 :
    outcome === "deferred" ? source.collectionFailures : 0;
  const retries = [15 * 60, 30 * 60];
  const delay = failed
    ? Math.min(retries[failures - 1] ?? source.collectionFrequency, source.collectionFrequency)
    : outcome === "deferred" ? 60 : source.collectionFrequency;
  return {
    nextRunAt: new Date(finished.getTime() + delay * 1000),
    collectionFailures: failures,
    collectionLeaseId: null,
    collectionLeaseUntil: null,
  };
}
