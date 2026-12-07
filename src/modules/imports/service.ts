import { Prisma } from "@prisma/client";
import { database } from "../../lib/database";
import { AppError, digest, logEvent } from "../../lib/security";
import type {
  CourseSourceConnector,
  NormalizedCourse,
  SourceSnapshot,
} from "../../connectors/core";
import { isSchedulable, sourceConnector } from "../../connectors/registry";
import { duplicateScore } from "../duplicates/rules";
import { evidenceFields, readReviewEvidence } from "../editorial/evidence";
import { applyAutomaticPublication, type PublicationProjection } from "./automatic";
import { inspectSnapshot, reconcileSnapshot } from "./lifecycle";
import { nextCollection } from "./schedule-policy";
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
  scheduled?: { leaseId: string },
) {
  const db = database(),
    actor = await db.administrativeUser.findUnique({ where: { id: userId } });
  if (!actor?.active || actor.role !== "ADMIN")
    throw new AppError(403, "Somente administradores executam coletas.");
  const source = await db.source.findUniqueOrThrow({ where: { key } });
  const connector = provided ?? sourceConnector(source);
  const context = { source, maxItems: 100 };
  const permission = await connector.canRun(context);
  const localFile =
    provided?.execution === "LOCAL_FILE" && source.type === "MANUAL";
  const automatic = connector.automaticPublication === true &&
    connector.sourceKey === source.key && !connector.execution &&
    source.type !== "MANUAL" &&
    (source.type !== "FIXTURE" || process.env.APP_ENV !== "production");
  if (scheduled && (dryRun || !isSchedulable(source, connector) ||
    source.collectionLeaseId !== scheduled.leaseId))
    throw new AppError(409, "Agendamento da fonte expirou ou foi desativado.");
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
            metadata: { ...connector.metadata, dryRun, actorUserId: userId, scheduled: !!scheduled },
          },
        });
        runId = run.id;
        let snapshot: SourceSnapshot | undefined;
        if (scheduled && connector.collectSnapshot) {
          const controller = new AbortController();
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            const deadline = new Promise<never>((_, reject) => {
              timer = setTimeout(() => {
                reject(new Error("Prazo da coleta esgotado."));
                controller.abort();
              }, 15_000);
            });
            snapshot = await Promise.race([
              connector.collectSnapshot({ ...context, signal: controller.signal }),
              deadline,
            ]);
          } finally {
            clearTimeout(timer);
          }
        }
        const items = snapshot?.items ?? await connector.collect(context);
        if (items.length > context.maxItems)
          throw new AppError(422, "Limite de itens excedido.");
        if ((snapshot?.withdrawals?.length ?? 0) > context.maxItems)
          throw new AppError(422, "Limite de retiradas excedido.");
        const observation = snapshot ? inspectSnapshot(snapshot) : null;
        if (automatic) {
          const lock = await tx.$queryRaw<{ locked: boolean }[]>
            `SELECT pg_try_advisory_xact_lock(210707, 2) AS locked`;
          if (!lock[0].locked)
            throw new AppError(409, "Outra publicação automática está em andamento. Repita a coleta.");
        }
        const firstSeen = new Set<string>();
        const repeated = new Set<string>();
        for (const { externalId } of items) {
          if (firstSeen.has(externalId)) repeated.add(externalId);
          firstSeen.add(externalId);
        }
        const projection: PublicationProjection = { published: new Map(), slugs: new Set() };
        const publicationBlocks: { externalId: string; reasons: string[] }[] = [];
        const knownInstitutions = new Map<string, boolean>();
        if (source.institutionId) knownInstitutions.set(source.institutionId, true);
        let created = 0,
          updated = 0,
          unchanged = 0,
          rejected = 0,
          review = 0,
          published = 0;
        for (const item of items) {
          let normalized: NormalizedCourse;
          let rejectionReason = "Não foi possível normalizar o registro.";
          try {
            normalized = await connector.normalize(item, context);
            if (automatic) {
              if (!item.externalId.trim() || repeated.has(item.externalId) ||
                normalized.externalId !== item.externalId || normalized.sourceId !== source.id ||
                (source.type === "FIXTURE") !== (normalized.demo === true)) {
                rejectionReason = "Identidade ausente, repetida ou incompatível com a fonte.";
                throw new Error(rejectionReason);
              }
              if (observation?.conflicts.has(item.externalId)) {
                rejectionReason = "A fonte informou retirada e oferta ativa para o mesmo curso.";
                throw new Error(rejectionReason);
              }
              const institutions = [normalized.institutionId];
              if (normalized.offeringInstitutionId != null) institutions.push(normalized.offeringInstitutionId);
              if (normalized.certifyingInstitutionId != null) institutions.push(normalized.certifyingInstitutionId);
              for (const id of institutions) {
                if (id && !knownInstitutions.has(id)) {
                  const institution = await tx.institution.findUnique({ where: { id }, select: { id: true } });
                  knownInstitutions.set(id, institution !== null);
                }
                if (!id || !knownInstitutions.get(id)) {
                  rejectionReason = "Instituição ausente ou não cadastrada.";
                  throw new Error(rejectionReason);
                }
              }
            }
          } catch {
            rejected++;
            observation?.seen.delete(item.externalId);
            if (automatic) publicationBlocks.push({ externalId: item.externalId, reasons: [rejectionReason] });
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
          if (!automatic && before?.contentHash === normalized.contentHash) {
            unchanged++;
            continue;
          }
          if (dryRun && !automatic) {
            before ? updated++ : created++;
            review++;
            continue;
          }
          const rawHash = digest(JSON.stringify(item.data));
          if (!dryRun) await tx.rawSourceRecord.upsert({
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
          if (automatic) {
            const outcome = await applyAutomaticPublication({
              tx, before, normalized, validation, externalId: item.externalId,
              runId: run.id, actorId: userId, sourceId: source.id, dryRun, projection,
            });
            if (outcome.changed) before ? updated++ : created++;
            else unchanged++;
            if (outcome.published) published++;
            if (outcome.reasons.length)
              publicationBlocks.push({ externalId: item.externalId, reasons: outcome.reasons });
            continue;
          }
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
        const now = new Date();
        const fullRun = !rejected && !observation?.problems.length;
        const lifecycle = observation
          ? await reconcileSnapshot(tx, source, run.id, now, observation, fullRun)
          : null;
        const metrics = lifecycle && {
          complete: fullRun,
          itemsWithdrawn: lifecycle.withdrawn,
          itemsAbsent: lifecycle.absent,
          missingForReview: lifecycle.missingForReview,
          countedAbsences: lifecycle.countAbsences,
          problems: observation?.problems ?? [],
        };
        const finished = await tx.importRun.update({
          where: { id: run.id },
          data: {
            status: !fullRun
              ? created + updated + unchanged + (lifecycle?.withdrawn ?? 0)
                ? "PARTIALLY_SUCCEEDED"
                : "FAILED"
              : "SUCCEEDED",
            finishedAt: now,
            itemsFound: items.length,
            itemsCreated: created,
            itemsUpdated: updated,
            itemsUnchanged: unchanged,
            itemsRejected: rejected,
            itemsSentToReview: review,
            itemsPublished: published,
            itemsPublicationBlocked: publicationBlocks.length,
            ...(automatic && { metadata: {
              ...connector.metadata, dryRun, actorUserId: userId, automaticPublication: true,
              scheduled: !!scheduled,
              publicationBlocks,
              ...(metrics && { collection: metrics }),
            } }),
            ...(observation?.problems.length && { errorMessage: observation.problems.join(" ") }),
          },
        });
        if (!dryRun) {
          const schedule = scheduled ? nextCollection(
            finished.status === "SUCCEEDED" ? "succeeded" :
              finished.status === "PARTIALLY_SUCCEEDED" ? "partial" : "failed",
            source,
            now,
          ) : localFile ? { nextRunAt: null } : {
            nextRunAt: new Date(now.getTime() + source.collectionFrequency * 1000),
          };
          const sourceChange = await tx.source.updateMany({
            where: {
              id: source.id,
              ...(scheduled && {
                collectionLeaseId: scheduled.leaseId, collectionLeaseUntil: { gt: now },
              }),
              ...(automatic && { active: true, collectionAllowed: true, publicAccessConfirmed: true }),
            },
            data: {
              lastRunAt: now,
              ...((scheduled ? fullRun : finished.status !== "FAILED")
                ? { lastSuccessAt: now, lastErrorMessage: null }
                : {
                    lastErrorAt: now,
                    lastErrorMessage: finished.errorMessage ||
                      (finished.status === "FAILED" ? "Todos os itens foram rejeitados" : "Parte dos itens foi rejeitada."),
                  }),
              ...(lifecycle?.countAbsences && { lastCompleteCollectionAt: now }),
              ...schedule,
            },
          });
          if (!sourceChange.count)
            throw new AppError(409, "A autorização ou o agendamento da fonte mudou durante a coleta.");
        }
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
              ...(automatic && { automaticPublication: true, published, publicationBlocked: publicationBlocks.length }),
              ...(scheduled && { scheduled: true, itemsWithdrawn: lifecycle?.withdrawn ?? 0 }),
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
      published: result.itemsPublished,
      publicationBlocked: result.itemsPublicationBlocked,
      rejected: result.itemsRejected,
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
        metadata: { dryRun, scheduled: !!scheduled, attempt: runId || "not-started" },
      },
    });
    if (!dryRun) await db.source.updateMany({
      where: { id: source.id, ...(scheduled && { collectionLeaseId: scheduled.leaseId }) },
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
