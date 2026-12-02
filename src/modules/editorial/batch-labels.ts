export const batchActionLabels = {
  APPROVE: "Aprovação",
  PUBLISH: "Publicação",
  REVERT: "Reversão",
};

export const batchStatusLabels = {
  PREVIEW: "Prévia",
  QUEUED: "Na fila",
  RUNNING: "Em andamento",
  SUCCEEDED: "Concluído",
  PARTIAL: "Concluído com pendências",
  FAILED: "Sem itens concluídos",
  CANCELLED: "Cancelado",
};

export const batchItemLabels = {
  PENDING: "Pendente",
  BLOCKED: "Bloqueado",
  SUCCEEDED: "Concluído",
  CONFLICT: "Alterado após a prévia",
  FAILED: "Falhou",
  CANCELLED: "Cancelado",
};

export const batchScopeLabels = {
  CATALOG_INSTITUTION: "Instituição no catálogo",
  OFFERER: "Instituição ofertante",
  CERTIFIER: "Instituição certificadora",
  PLATFORM: "Plataforma",
};

export { editorialStatusLabels as courseStatusLabels } from "./labels";

export function issueMessages(input: unknown): string[] {
  return Array.isArray(input)
    ? input.flatMap((entry) => typeof entry?.message === "string" ? [entry.message] : [])
    : [];
}
