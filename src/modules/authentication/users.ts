import { z } from "zod";
import { hash } from "@node-rs/argon2";
import { database } from "../../lib/database";
import { AppError, rateLimit } from "../../lib/security";
import { adminHashOptions, adminPassword } from "./service";

export async function createUser(actorId: string, input: unknown) {
  const data = z
    .object({
      name: z.string().trim().min(2).max(120),
      email: z.email().max(254).transform((value) => value.toLowerCase()),
      password: adminPassword,
      role: z.enum(["OPERATOR", "EDITOR", "ADMIN"]),
    })
    .strict()
    .parse(input);
  const db = database();
  const actor = await db.administrativeUser.findUnique({ where: { id: actorId } });
  if (!actor?.active || actor.role !== "ADMIN")
    throw new AppError(403, "Somente administradores podem criar usuários.");
  await rateLimit("admin-user-create", actorId, 10);
  if (await db.administrativeUser.findUnique({ where: { email: data.email } }))
    throw new AppError(409, "Já existe um usuário com este e-mail.");
  const passwordHash = await hash(data.password, adminHashOptions);
  return db.$transaction(async (tx) => {
    const created = await tx.administrativeUser.create({
      data: {
        name: data.name,
        email: data.email,
        passwordHash,
        role: data.role,
      },
      select: { id: true, name: true, email: true, role: true, active: true },
    });
    await tx.auditEvent.create({
      data: {
        actorUserId: actorId,
        action: "USER_CREATED",
        entityType: "AdministrativeUser",
        entityId: created.id,
        metadata: { email: created.email, role: created.role },
      },
    });
    return { message: "Usuário administrativo criado.", user: created };
  });
}

export async function updateUser(actorId: string, input: unknown) {
  const data = z
    .object({
      id: z.string(),
      active: z.boolean(),
      role: z.enum(["OPERATOR", "EDITOR", "ADMIN"]),
    })
    .parse(input);
  if (data.id === actorId)
    throw new AppError(
      400,
      "Peça a outro administrador para alterar seu acesso.",
    );
  return database().$transaction(async (tx) => {
    const actor = await tx.administrativeUser.findUnique({
      where: { id: actorId },
    });
    if (!actor?.active || actor.role !== "ADMIN")
      throw new AppError(
        403,
        "Somente administradores podem alterar usuários.",
      );
    const before = await tx.administrativeUser.findUniqueOrThrow({
      where: { id: data.id },
    });
    await tx.administrativeUser.update({
      where: { id: data.id },
      data: { active: data.active, role: data.role },
    });
    await tx.administrativePasswordReset.deleteMany({ where: { userId: data.id } });
    await tx.session.deleteMany({ where: { userId: data.id } });
    await tx.auditEvent.create({
      data: {
        actorUserId: actorId,
        action: "USER_UPDATED",
        entityType: "AdministrativeUser",
        entityId: data.id,
        metadata: {
          before: { role: before.role, active: before.active },
          after: { role: data.role, active: data.active },
        },
      },
    });
    return {
      message: "Acesso atualizado. As sessões anteriores foram encerradas.",
    };
  });
}

export async function listUsers() {
  return database().administrativeUser.findMany({
    select: { id: true, name: true, email: true, active: true, role: true },
    take: 100,
    orderBy: { name: "asc" },
  });
}
