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

export const admissionMethodLabels = {
  NONE: "Sem seleção", FIRST_COME: "Ordem de inscrição", LOTTERY: "Sorteio", ENTRANCE_EXAM: "Prova de ingresso",
  TEST: "Teste", CURRICULUM_REVIEW: "Análise curricular", INTERVIEW: "Entrevista", OTHER: "Outro", UNKNOWN: "A confirmar",
} satisfies Record<import("@prisma/client").AdmissionMethod, string>;

export const registrationStatusLabels = {
  UPCOMING: "Abre em breve", OPEN: "Inscrições abertas", CLOSING_SOON: "Últimas 48 horas", CONTINUOUS: "Fluxo contínuo",
  WAITLIST: "Lista de espera", CLOSED: "Encerrado", SUSPENDED: "Suspenso", UNCONFIRMED: "Informação a confirmar",
} satisfies Record<import("@prisma/client").RegistrationStatus, string>;

const brasiliaParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** Valor de um campo datetime-local no horário de Brasília. */
export function toBrasiliaInput(date: Date) {
  const part = Object.fromEntries(brasiliaParts.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}`;
}

/** Instante correspondente a um campo datetime-local preenchido no horário de Brasília. */
export function fromBrasiliaInput(value: string) {
  const wall = Date.parse(value + "Z");
  const offset = (instant: number) => Date.parse(toBrasiliaInput(new Date(instant)) + "Z") - instant;
  return new Date(wall - offset(wall - offset(wall)));
}
