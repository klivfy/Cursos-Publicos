export const roleLabels: Record<string, string> = {
  OPERATOR: "Operador",
  EDITOR: "Editor",
  ADMIN: "Administrador",
};

export const importStatusLabels: Record<string, string> = {
  RUNNING: "Em andamento",
  SUCCEEDED: "Concluída",
  PARTIALLY_SUCCEEDED: "Concluída com ressalvas",
  FAILED: "Falhou",
};

export function label(map: Record<string, string>, key: string) {
  return map[key] ?? key;
}

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function formatDateTime(date: Date) {
  return dateTime.format(date);
}

export const editorialStatusLabels = {
  IMPORTED: "Importado", IN_REVIEW: "Em revisão", APPROVED: "Aprovado",
  PUBLISHED: "Publicado", OUTDATED: "Desatualizado", REJECTED: "Rejeitado", ARCHIVED: "Arquivado",
} satisfies Record<import("@prisma/client").EditorialStatus, string>;

export const duplicateStatusLabels: Record<string, string> = {
  PENDING: "Pendente", CONFIRMED: "Confirmada", DISMISSED: "Descartada",
};

export const reportStatusLabels: Record<string, string> = {
  NEW: "Novo", IN_REVIEW: "Em revisão", RESOLVED: "Resolvido", DISMISSED: "Improcedente",
};
