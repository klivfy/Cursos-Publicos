import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError, digest } from "../../lib/security";

const limit = 100;
const slug = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .max(250);
const mutation = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set"), slug, saved: z.boolean() }).strict(),
  z
    .object({ action: z.literal("import"), slugs: z.array(slug).max(limit) })
    .strict(),
  z.object({ action: z.literal("clear") }).strict(),
]);

export async function favoriteSlugs(
  accountId: string,
  db: Prisma.TransactionClient = database(),
) {
  const rows = await db.$queryRaw<{ slug: string }[]>`
    SELECT COALESCE(c."publishedData"->>'slug', c.slug) AS slug
    FROM "PublicAccountFavorite" f JOIN "Course" c ON c.id = f."courseId"
    WHERE f."accountId" = ${accountId}
    ORDER BY f."createdAt", c.id`;
  return rows.map(({ slug }) => slug);
}

export async function changeFavorites(
  accountId: string,
  sessionToken: string,
  input: unknown,
) {
  const command = mutation.parse(input);
  return database().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "PublicAccount" WHERE id = ${accountId} FOR UPDATE`;
    const activeSession = await tx.publicAccountSession.findFirst({
      where: {
        accountId,
        tokenHash: digest(sessionToken),
        expiresAt: { gt: new Date() },
        account: {
          disabledAt: null,
          OR: [
            { emailVerifiedAt: { not: null } },
            { phoneVerifiedAt: { not: null } },
          ],
        },
      },
      select: { tokenHash: true },
    });
    if (!activeSession)
      throw new AppError(401, "Entre novamente para continuar.");
    if (command.action === "clear") {
      await tx.publicAccountFavorite.deleteMany({ where: { accountId } });
      return [];
    }
    const slugs = command.action === "import" ? command.slugs : [command.slug];
    const removing = command.action === "set" && !command.saved;
    const courses = await tx.course.findMany({
      where: removing
        ? {
            OR: [
              { slug: command.slug },
              { publishedData: { path: ["slug"], equals: command.slug } },
            ],
          }
        : {
            archivedAt: null,
            OR: slugs.map((slug) => ({
              publishedData: { path: ["slug"], equals: slug },
            })),
          },
      select: { id: true },
    });
    if (removing) {
      await tx.publicAccountFavorite.deleteMany({
        where: {
          accountId,
          courseId: { in: courses.map((course) => course.id) },
        },
      });
    } else {
      if (command.action === "set" && !courses.length)
        throw new AppError(404, "Curso indisponível.");
      await tx.publicAccountFavorite.createMany({
        data: courses.map((course) => ({ accountId, courseId: course.id })),
        skipDuplicates: true,
      });
      if (
        (await tx.publicAccountFavorite.count({ where: { accountId } })) > limit
      )
        throw new AppError(
          409,
          "A conta pode guardar até 100 cursos favoritos.",
        );
    }
    return favoriteSlugs(accountId, tx);
  });
}
