import { demoSchema, normalizeDemo } from "../src/connectors/fixtures/demo";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { z } from "zod";
import { database } from "../src/lib/database";
import {
  Prisma,
  Modality,
  PublicSphere,
  AdmissionMethod,
  RegistrationStatus,
} from "@prisma/client";
export async function seed() {
  if (
    !["development", "test", "staging"].includes(
      process.env.APP_ENV || "development",
    )
  )
    throw Error("Seed demonstrativo bloqueado neste ambiente.");
  const rows = z
    .array(demoSchema)
    .parse(
      JSON.parse(
        await readFile(
          new URL("../public/cursos.json", import.meta.url),
          "utf8",
        ),
      ),
    );
  const db = database();
  let created = 0;
  await db.$transaction(
    async (tx) => {
      for (const row of rows) {
        const key = row.sigla.toLowerCase().replace(/[^a-z0-9]/g, "");
        const institution = await tx.institution.upsert({
          where: { slug: key },
          update: {},
          create: {
            slug: key,
            name: row.institution,
            acronym: row.sigla,
            publicSphere: (
              {
                Federal: "FEDERAL",
                Estadual: "STATE",
                Municipal: "MUNICIPAL",
              } as const
            )[row.sphere] as PublicSphere,
            officialUrl: row.url || null,
          },
        });
        const source = await tx.source.upsert({
          where: { key: "fixture-" + key },
          update: {},
          create: {
            key: "fixture-" + key,
            name: row.institution + " · demonstração",
            institutionId: institution.id,
            type: "FIXTURE",
            active: true,
            publicAccessConfirmed: true,
            collectionAllowed: true,
          },
        });
        const contentHash = createHash("sha256")
          .update(JSON.stringify(row))
          .digest("hex");
        await tx.rawSourceRecord.upsert({
          where: {
            sourceId_externalId_contentHash: {
              sourceId: source.id,
              externalId: row.slug,
              contentHash,
            },
          },
          update: {},
          create: {
            sourceId: source.id,
            externalId: row.slug,
            contentHash,
            rawData: row,
            originalUrl: row.url || null,
            processingStatus: "NORMALIZED",
          },
        });
        const exists = await tx.course.findUnique({
          where: { slug: row.slug },
        });
        if (exists) continue;
        const course = await tx.course.create({
          data: normalizeDemo(row, source.id, institution.id),
        });
        await tx.courseChange.create({
          data: {
            courseId: course.id,
            origin: "SYSTEM",
            changeType: "SEED",
            beforeData: Prisma.JsonNull,
            afterData: row,
            reason: "Migração demonstrativa; aguarda aprovação editorial",
          },
        });
        created++;
      }
      await tx.source.upsert({
        where: { key: "evg-official-pending" },
        update: {},
        create: {
          key: "evg-official-pending",
          name: "Escola Virtual Gov · aguardando autorização",
          type: "CSV",
          baseUrl: "https://www.escolavirtual.gov.br/catalogo",
          robotsUrl: "https://www.escolavirtual.gov.br/robots.txt",
          active: false,
          publicAccessConfirmed: false,
          collectionAllowed: false,
        },
      });
      await tx.auditEvent.create({
        data: {
          action: "SEED",
          entityType: "Course",
          metadata: { created, total: rows.length },
        },
      });
    },
    { timeout: 30000 },
  );
  return { created, total: rows.length };
}
if (process.argv[1]?.endsWith("seed.ts"))
  seed()
    .then(console.log)
    .finally(() => database().$disconnect());
