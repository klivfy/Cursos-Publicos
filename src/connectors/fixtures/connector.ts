import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { demoSchema, normalizeDemo } from "./demo";
import {
  validateNormalized,
  type CourseSourceConnector,
  type ConnectorContext,
  type RawSourceItem,
} from "../core";
export class FixtureConnector implements CourseSourceConnector {
  version = "1.0.0";
  sourceName = "Catálogo demonstrativo local";
  get automaticPublication() {
    return process.env.APP_ENV !== "production" &&
      process.env.FIXTURE_AUTOMATIC_PUBLICATION === "true";
  }
  constructor(public sourceKey: string) {}
  async canRun({ source }: ConnectorContext) {
    return {
      allowed:
        source.type === "FIXTURE" &&
        source.active &&
        source.publicAccessConfirmed &&
        source.collectionAllowed,
      reason: "Requer fonte local ativa e autorizada.",
    };
  }
  async collect(context: ConnectorContext) {
    const rows = z
      .array(demoSchema)
      .max(1000)
      .parse(
        JSON.parse(
          await readFile(resolve(process.cwd(), "public/cursos.json"), "utf8"),
        ),
      );
    return rows
      .filter(
        (row) =>
          "fixture-" + row.sigla.toLowerCase().replace(/[^a-z0-9]/g, "") ===
          context.source.key,
      )
      .slice(0, context.maxItems)
      .map((row) => ({
        externalId: row.slug,
        data: row,
        originalUrl: row.url || null,
      }));
  }
  async collectSnapshot(context: ConnectorContext) {
    const items = await this.collect({ ...context, maxItems: context.maxItems + 1 });
    return { items: items.slice(0, context.maxItems), complete: items.length <= context.maxItems };
  }
  async normalize(item: RawSourceItem, { source }: ConnectorContext) {
    if (!source.institutionId) throw Error("Instituição obrigatória");
    return normalizeDemo(item.data, source.id, source.institutionId);
  }
  validate = validateNormalized;
}
