import { Prisma } from "@prisma/client";
import { database } from "../../lib/database";
import { AppError, digest, logEvent } from "../../lib/security";
import type {
  CourseSourceConnector,
  NormalizedCourse,
} from "../../connectors/core";
import { FixtureConnector } from "../../connectors/fixtures/connector";
import { PendingOfficialConnector } from "../../connectors/real/adapter";
import { duplicateScore } from "../duplicates/rules";
import { evidenceFields, readReviewEvidence } from "../editorial/evidence";
const json = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const critical = [
  "free",
  "certificate",
  "certificateFree",
  "registrationEnd",
  "registrationStatus",
  "admissionMethod",
  "admissionAssessment",
  "lottery",
  "modality",
  "officialUrl",
  "institutionId",
  "continuousEnrollment",
];
export function changeType(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
) {
  const changed = Object.keys(after).filter(
    (key) =>
      ![
        "contentHash",
        "warnings",
        "editorialStatus",
        "verifiedAt",
        "collectedAt",
      ].includes(key) &&
      JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
  if (!changed.length) return "NONE";
  if (after.registrationStatus === "CLOSED") return "COURSE_CLOSED";
  if (
    before.registrationStatus === "CLOSED" &&
    after.registrationStatus !== "CLOSED"
  )
    return "COURSE_REOPENED";
  return changed.some((key) => critical.includes(key))
    ? "CRITICAL"
    : "NON_CRITICAL";
}
export async function importSource(
  userId: string,
  key: string,
  dryRun = false,
  provided?: CourseSourceConnector,
) {
  const db = database(),
    actor = await db.administrativeUser.findUnique({ where: { id: userId } });
  if (!actor?.active || actor.role !== "ADMIN")
    throw new AppError(403, "Somente administradores executam coletas.");
  const source = await db.source.findUniqueOrThrow({ where: { key } });
  const connector: CourseSourceConnector =
    provided ||
    (source.type === "FIXTURE"
      ? new FixtureConnector(key)
      : new PendingOfficialConnector());
  const context = { source, maxItems: 100 };
  const permission = await connector.canRun(context);
  const localFile =
    provided?.execution === "LOCAL_FILE" && source.type === "MANUAL";
  if (
    !source.active ||
    (!source.collectionAllowed && !localFile) ||
    !source.publicAccessConfirmed ||
    !permission.allowed
  )
    throw new AppError(403, permission.reason);
  // Importação confirmada para produção: só grava depois de uma simulação bem
  // sucedida do mesmo arquivo e lote, pela mesma fonte, nas últimas 24 horas.
  const meta = (connector.metadata ?? {}) as Record<string, unknown>;
  if (meta.productionConfirmed === true && !dryRun) {
    const rehearsal = await db.importRun.findFirst({
      where: {
        sourceId: source.id,
        status: { in: ["SUCCEEDED", "PARTIALLY_SUCCEEDED"] },
        startedAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) },
        AND: [
          { metadata: { path: ["dryRun"], equals: true } },
          { metadata: { path: ["csvSha256"], equals: String(meta.csvSha256) } },
          { metadata: { path: ["offset"], equals: Number(meta.offset) } },
          { metadata: { path: ["limit"], equals: Number(meta.limit) } },
        ],
      },
      select: { id: true },
    });
    if (!rehearsal)
      throw new AppError(
        409,
        "Em produção, simule antes o mesmo arquivo e lote com --dry-run (válido por 24 horas).",
      );
  }
  let runId: string | undefined;
  const started = Date.now();
  try {
    const result = await db.$transaction(
      async (tx) => {
        const lock = await tx.$queryRaw<
          { locked: boolean }[]
        >`SELECT pg_try_advisory_xact_lock(hashtext(${source.id})) AS locked`;
        if (!lock[0].locked)
          throw new AppError(
            409,
            "Já existe coleta em execução para esta fonte.",
          );
        const run = await tx.importRun.create({
          data: {
            sourceId: source.id,
            connectorVersion: connector.version,
            status: "RUNNING",
            metadata: { ...connector.metadata, dryRun, actorUserId: userId },
          },
        });
        runId = run.id;
        const items = await connector.collect(context);
        if (items.length > context.maxItems)
          throw new AppError(422, "Limite de itens excedido.");
        let created = 0,
          updated = 0,
          unchanged = 0,
          rejected = 0,
          review = 0;
        for (const item of items) {
          let normalized: NormalizedCourse;
          try {
            normalized = await connector.normalize(item, context);
          } catch {
            rejected++;
            if (!dryRun)
              await tx.rawSourceRecord.upsert({
                where: {
                  sourceId_externalId_contentHash: {
                    sourceId: source.id,
                    externalId: item.externalId,
                    contentHash: digest(JSON.stringify(item.data)),
                  },
                },
                update: {},
                create: {
                  sourceId: source.id,
                  externalId: item.externalId,
                  contentHash: digest(JSON.stringify(item.data)),
                  rawData: item.data,
                  originalUrl: item.originalUrl,
                  processingStatus: "REJECTED",
                },
              });
            continue;
          }
          const validation = connector.validate(normalized);
          const before = await tx.course.findUnique({
            where: {
              sourceId_externalId: {
                sourceId: source.id,
                externalId: item.externalId,
              },
            },
          });
          if (before?.contentHash === normalized.contentHash) {
            unchanged++;
            continue;
          }
          if (dryRun) {
            before ? updated++ : created++;
            review++;
            continue;
          }
          const rawHash = digest(JSON.stringify(item.data));
          await tx.rawSourceRecord.upsert({
            where: {
              sourceId_externalId_contentHash: {
                sourceId: source.id,
                externalId: item.externalId,
                contentHash: rawHash,
              },
            },
            update: {},
            create: {
              sourceId: source.id,
              externalId: item.externalId,
              contentHash: rawHash,
              rawData: item.data,
              originalUrl: item.originalUrl,
              processingStatus: validation.valid ? "NORMALIZED" : "IN_REVIEW",
            },
          });
          const reviewed = before ? readReviewEvidence(before.reviewEvidence) : [];
          const protectedFields = new Set(reviewed.flatMap(({ fields }) => fields));
          const sourceDifferences = [...protectedFields].filter((field) =>
            before && field in before && field in normalized &&
            JSON.stringify(before[field as keyof typeof before]) !==
              JSON.stringify(normalized[field as keyof typeof normalized]),
          );
          const retained = Object.fromEntries(sourceDifferences.map((field) =>
            [field, before![field as keyof typeof before]],
          ));
          const data = {
            ...normalized,
            ...retained,
            ...(before?.verifiedAt && { evidenceLocation: before.evidenceLocation }),
            editorialStatus: "IN_REVIEW" as const,
            warnings: [
              ...validation.warnings,
              ...sourceDifferences.map((field) => `Fonte alterou ${evidenceFields[field]}. Confira a evidência editorial.`),
            ],
          };
          let course;
          if (before) {
            const change = sourceDifferences.length ? "CRITICAL" : changeType(
              json(before) as Record<string, unknown>,
              json(data) as Record<string, unknown>,
            );
            const changed = await tx.course.updateMany({
              where: { id: before.id, version: before.version },
              data: { ...data, version: { increment: 1 } },
            });
            if (!changed.count)
              throw new AppError(
                409,
                "O curso foi editado durante a importação. Repita a coleta.",
              );
            course = await tx.course.findUniqueOrThrow({
              where: { id: before.id },
            });
            await tx.courseChange.create({
              data: {
                courseId: course.id,
                importRunId: run.id,
                origin: "IMPORT",
                changeType: change,
                beforeData: json({ ...before, publishedData: undefined }),
                afterData: json({ ...course, publishedData: undefined }),
                reason:
                  data.warnings.join("; ") ||
                  "Mudança exige revisão editorial",
              },
            });
            updated++;
          } else {
            course = await tx.course.create({ data });
            created++;
            await tx.courseChange.create({
              data: {
                courseId: course.id,
                importRunId: run.id,
                origin: "IMPORT",
                changeType: "CREATED",
                beforeData: Prisma.JsonNull,
                afterData: json(course),
                reason: "Importação sem publicação automática",
              },
            });
          }
          review++;
          const candidates = await tx.course.findMany({
            where: {
              institutionId: course.institutionId,
              id: { not: course.id },
            },
            take: 200,
          });
          for (const other of candidates) {
            const score = duplicateScore(course, other);
            if (score.score < 70) continue;
            const ids = [course.id, other.id].sort();
            await tx.duplicateCandidate.upsert({
              where: {
                firstCourseId_secondCourseId: {
                  firstCourseId: ids[0],
                  secondCourseId: ids[1],
                },
              },
              update: {},
              create: {
                firstCourseId: ids[0],
                secondCourseId: ids[1],
                ...score,
              },
            });
          }
        }
        const finished = await tx.importRun.update({
          where: { id: run.id },
          data: {
            status: rejected
              ? created + updated + unchanged
                ? "PARTIALLY_SUCCEEDED"
                : "FAILED"
              : "SUCCEEDED",
            finishedAt: new Date(),
            itemsFound: items.length,
            itemsCreated: created,
            itemsUpdated: updated,
            itemsUnchanged: unchanged,
            itemsRejected: rejected,
            itemsSentToReview: review,
          },
        });
        await tx.source.update({
          where: { id: source.id },
          data: {
            lastRunAt: new Date(),
            ...(finished.status !== "FAILED"
              ? { lastSuccessAt: new Date(), lastErrorMessage: null }
              : {
                  lastErrorAt: new Date(),
                  lastErrorMessage: "Todos os itens foram rejeitados",
                }),
            nextRunAt: localFile
              ? null
              : new Date(Date.now() + source.collectionFrequency * 1000),
          },
        });
        await tx.auditEvent.create({
          data: {
            actorUserId: userId,
            action: dryRun ? "IMPORT_DRY_RUN" : "IMPORT",
            entityType: "ImportRun",
            entityId: run.id,
            metadata: {
              ...(connector.metadata ?? {}),
              sourceId: source.id,
              environment: process.env.APP_ENV || "development",
            },
          },
        });
        return finished;
      },
      { timeout: 30000, maxWait: 5000 },
    );
    logEvent("import_completed", {
      source: key,
      durationMs: Date.now() - started,
      items: result.itemsFound,
    });
    return result;
  } catch (error) {
    if (error instanceof AppError && error.status === 409) throw error;
    await db.importRun.create({
      data: {
        sourceId: source.id,
        connectorVersion: connector.version,
        status: "FAILED",
        finishedAt: new Date(),
        errorMessage:
          "Importação interrompida. Consulte o responsável técnico.",
        metadata: { dryRun, attempt: runId || "not-started" },
      },
    });
    await db.source.update({
      where: { id: source.id },
      data: {
        lastRunAt: new Date(),
        lastErrorAt: new Date(),
        lastErrorMessage:
          "Falha de importação; nenhuma atualização parcial aplicada.",
      },
    });
    logEvent("import_failed", {
      source: key,
      durationMs: Date.now() - started,
    });
    throw new AppError(
      502,
      "Importação interrompida. Nenhuma alteração parcial foi aplicada.",
    );
  }
}
