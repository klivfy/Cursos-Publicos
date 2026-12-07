import type { Source } from "@prisma/client";
import { FixtureConnector } from "./fixtures/connector";
import { PendingOfficialConnector } from "./real/adapter";
import type { CourseSourceConnector } from "./core";

export function sourceConnector(source: Pick<Source, "key" | "type">): CourseSourceConnector {
  if (source.type === "FIXTURE") return new FixtureConnector(source.key);
  return new PendingOfficialConnector();
}

export function isSchedulable(
  source: Pick<Source, "key" | "type" | "active" | "collectionAllowed" | "publicAccessConfirmed">,
  connector = sourceConnector(source),
) {
  return source.active && source.collectionAllowed && source.publicAccessConfirmed &&
    source.type !== "MANUAL" && connector.execution !== "LOCAL_FILE" &&
    (source.type !== "FIXTURE" || process.env.APP_ENV !== "production") &&
    connector.automaticPublication === true && connector.sourceKey === source.key &&
    typeof connector.collectSnapshot === "function";
}
