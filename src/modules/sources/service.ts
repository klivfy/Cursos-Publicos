import { adminPageSize, scopeSources, type EditorialScope } from "../editorial/scope";
import { failedSource } from "../editorial/queries";
import { z } from "zod";
import { database } from "../../lib/database";
import { evgSourceKey, evgExportUrl } from "../../connectors/real/evg-catalog";
import { isSchedulable } from "../../connectors/registry";
import { AppError } from "../../lib/security";
import { Prisma } from "@prisma/client";

export const cpsMoocSourceKey = "cps-mooc";
const cpsMoocUrl = "https://cursosmooc.cps.sp.gov.br/";
export const manualReviewSourceWhere = {
  key: cpsMoocSourceKey,
  baseUrl: cpsMoocUrl,
  type: "MANUAL",
  active: true,
  publicAccessConfirmed: true,
  collectionAllowed: false,
  institution: { is: { active: true } },
} satisfies Prisma.SourceWhereInput;

export function listManualReviewSources() {
  return database().source.findMany({
    where: manualReviewSourceWhere,
    select: { id: true, name: true },
  });
}

export async function updateSource(actorId: string, input: unknown) {
  const values = z
    .object({
      id: z.string(),
      active: z.boolean(),
      collectionAllowed: z.boolean(),
      collectionFrequency: z.coerce.number().int().min(3600).max(2592000),
    })
    .parse(input);
  return database().$transaction(async (tx) => {
    const actor = await tx.administrativeUser.findUnique({
      where: { id: actorId },
    });
    if (!actor?.active || actor.role !== "ADMIN")
      throw new AppError(403, "Somente administradores gerenciam fontes.");
    const before = await tx.source.findUniqueOrThrow({
      where: { id: values.id },
    });
    const supportedManual =
      before.type === "MANUAL" &&
      ((before.key === evgSourceKey && before.baseUrl === evgExportUrl) ||
        (before.key === cpsMoocSourceKey && before.baseUrl === cpsMoocUrl)) &&
      before.publicAccessConfirmed &&
      before.institutionId;
    const supportsCollection = isSchedulable({ ...before, active: true, collectionAllowed: true });
    if (
      before.type !== "FIXTURE" && !supportsCollection &&
      (values.collectionAllowed || (values.active && !supportedManual))
    )
      throw new AppError(
        403,
        "A coleta automática exige autorização documentada.",
      );
    const { id, ...data } = values;
    const permissionChanged = before.active !== data.active || before.collectionAllowed !== data.collectionAllowed;
    await tx.source.update({
      where: { id },
      data: {
        ...data,
        ...(permissionChanged || before.collectionFrequency !== data.collectionFrequency
          ? { nextRunAt: null, collectionLeaseId: null, collectionLeaseUntil: null } : {}),
      },
    });
    await tx.auditEvent.create({
      data: {
        actorUserId: actorId,
        action: "SOURCE_UPDATED",
        entityType: "Source",
        entityId: id,
        metadata: {
          before: {
            active: before.active,
            collectionAllowed: before.collectionAllowed,
            collectionFrequency: before.collectionFrequency,
          },
          after: data,
        },
      },
    });
    return { message: "Fonte atualizada." };
  });
}

export async function listSources(scope: EditorialScope, failed: boolean, page: number) {
  const db = database();
  const where = { ...scopeSources(scope), ...(failed && failedSource) };
  const [total, rows] = await db.$transaction([
    db.source.count({ where }),
    db.source.findMany({
      where,
      include: {
        runs: { orderBy: [{ startedAt: "desc" }, { id: "desc" }], take: 10 },
        _count: { select: { courses: { where: {
          archivedAt: null, publishedData: { not: Prisma.AnyNull },
          missedCompleteCollections: { gte: 2 },
        } } } },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      skip: (page - 1) * adminPageSize, take: adminPageSize,
    }),
  ], { isolationLevel: "RepeatableRead" });
  return { total, rows };
}
export async function createSource(actorId: string, input: unknown) {
  const data = z
    .object({
      key: z.string().regex(/^[a-z0-9-]{3,80}$/),
      name: z.string().trim().min(3).max(150),
      institutionId: z.string().min(1),
      type: z.enum(["CSV", "JSON", "API", "HTML", "PDF", "MANUAL"]),
      baseUrl: z.url().startsWith("https://"),
      termsUrl: z.union([z.url().startsWith("https://"), z.literal("")]),
    })
    .strict()
    .parse(input);
  return database().$transaction(async (tx) => {
    const actor = await tx.administrativeUser.findUnique({
      where: { id: actorId },
    });
    if (!actor?.active || actor.role !== "ADMIN")
      throw new AppError(403, "Somente administradores cadastram fontes.");
    const source = await tx.source.create({
      data: {
        ...data,
        termsUrl: data.termsUrl || null,
        active: false,
        collectionAllowed: false,
        publicAccessConfirmed: false,
      },
    });
    await tx.auditEvent.create({
      data: {
        actorUserId: actorId,
        action: "SOURCE_CREATED",
        entityType: "Source",
        entityId: source.id,
      },
    });
    return {
      message:
        "Fonte cadastrada, aguardando validação do conector e autorização.",
    };
  });
}
