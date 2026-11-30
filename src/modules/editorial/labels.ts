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
