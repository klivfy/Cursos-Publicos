import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { database } from "../../lib/database";
import { AppError } from "../../lib/security";
import { adminPage, adminPageSize, filterValue } from "../editorial/scope";

export const auditActions: Record<string, string> = {
  COURSE_CREATED: "Rascunho cadastrado", edit: "Rascunho editado", review: "Enviado para revisão",
  approve: "Curso aprovado", publish: "Curso publicado", archive: "Curso arquivado",
  reject: "Curso rejeitado", outdated: "Marcado como desatualizado", discard: "Rascunho descartado",
  "close-registration": "Inscrições encerradas",
  SOURCE_CREATED: "Fonte cadastrada", SOURCE_UPDATED: "Fonte atualizada",
  IMPORT: "Importação executada", IMPORT_DRY_RUN: "Importação simulada",
  DUPLICATE_RESOLVED: "Duplicata analisada", REPORT_RESOLVED: "Relato analisado",
  REPORT_TEXT_REDACTED: "Texto do relato removido", ALERT_ERASED: "Alerta excluído",
  USER_CREATED: "Usuário cadastrado", USER_UPDATED: "Acesso atualizado",
  ADMIN_PASSWORD_RESET: "Senha redefinida", ADMIN_PASSWORD_CHANGED: "Senha alterada",
  LOGIN: "Entrada", LOGIN_FAILED: "Tentativa de entrada recusada", LOGOUT: "Saída",
  EDITORIAL_BATCH_CONFIRMED: "Lote confirmado", EDITORIAL_BATCH_CANCELLED: "Lote cancelado",
  EDITORIAL_BATCH_FINISHED: "Lote encerrado", EDITORIAL_BATCH_ITEM_REVERTED: "Decisão revertida",
};
export const auditEntities: Record<string, string> = {
  Course: "Curso", Source: "Fonte", ImportRun: "Importação", DuplicateCandidate: "Duplicata",
  UserReport: "Relato", Alert: "Alerta", AdministrativeUser: "Usuário administrativo",
  Session: "Sessão", EditorialBatch: "Lote editorial",
};
const searchableEntities = ["Course", "Source", "ImportRun", "DuplicateCandidate", "EditorialBatch"];
const referencePattern = /^[a-zA-Z0-9_-]{1,100}$/;
const day = z.iso.date();
export function auditFilters(params: Record<string, unknown>) {
  const action = filterValue(params.acao);
  const type = filterValue(params.entidade);
  const reference = filterValue(params.referencia);
  const from = filterValue(params.inicio, 11);
  const until = filterValue(params.fim, 11);
  const valid = (!action || Object.hasOwn(auditActions, action)) &&
    (!type || Object.hasOwn(auditEntities, type)) &&
    (!reference || referencePattern.test(reference)) &&
    (!from || day.safeParse(from).success) && (!until || day.safeParse(until).success) &&
    (!from || !until || from <= until);
  return { action, type, reference, from, until, valid, page: adminPage(params.p) };
}

function nextDay(day: string) {
  const start = new Date(day + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() + 1);
  return start;
}

const exportLimit = 1000;
const auditSelect = { id: true, action: true, entityType: true, entityId: true, createdAt: true } as const;

export async function searchAudit(actorId: string, filters: ReturnType<typeof auditFilters>, exportAll = false) {
  if (!filters.valid) throw new AppError(400, "Confira as opções e o intervalo de datas.");
  const where: Prisma.AuditEventWhereInput = {
    action: filters.action || undefined,
    entityType: filters.type || undefined,
    ...(filters.reference && {
      entityId: filters.reference,
      AND: [{ entityType: { in: searchableEntities } }],
    }),
    ...(filters.from || filters.until ? { createdAt: {
      gte: filters.from ? new Date(filters.from + "T00:00:00Z") : undefined,
      lt: filters.until ? nextDay(filters.until) : undefined,
    } } : {}),
  };

  return database().$transaction(async (tx) => {
    const [actor] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "AdministrativeUser" WHERE id = ${actorId} AND active AND role = 'ADMIN' FOR SHARE`;
    if (!actor) throw new AppError(403, "A auditoria é restrita à administração.");
    const total = await tx.auditEvent.count({ where });
    if (exportAll && total > exportLimit)
      throw new AppError(422, "Refine os filtros para exportar até 1.000 eventos.");
    const rows = await tx.auditEvent.findMany({
      where, select: auditSelect, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: exportAll ? 0 : (filters.page - 1) * adminPageSize,
      take: exportAll ? exportLimit : adminPageSize,
    });
    return {
      total, rows: rows.map(({ id, action, entityType, entityId, createdAt }) => ({
        id, createdAt,
        action: Object.hasOwn(auditActions, action) ? auditActions[action] : "Ação não catalogada",
        entity: Object.hasOwn(auditEntities, entityType) ? auditEntities[entityType] : "Entidade não catalogada",
        reference: searchableEntities.includes(entityType) && entityId && referencePattern.test(entityId) ? entityId : null,
      })),
    };
  }, { isolationLevel: "RepeatableRead" });
}
