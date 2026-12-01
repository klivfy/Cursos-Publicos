import type { Course } from "@prisma/client";
import { evidenceFields, languageLabels } from "./evidence";
import { formatDateTime } from "./labels";

export const publicationFields = {
  title: evidenceFields.title, summary: "Resumo", description: "Descrição",
  officialUrl: "URL oficial", free: evidenceFields.free, certificate: evidenceFields.certificate,
  certificateFree: evidenceFields.certificateFree, modality: evidenceFields.modality,
  admissionMethod: "Forma de ingresso", workloadHours: evidenceFields.workloadHours, languageCode: evidenceFields.languageCode,
} as const;

export const detailPublicationFields = {
  ...publicationFields,
  admissionAssessment: evidenceFields.admissionAssessment, lottery: evidenceFields.lottery,
  registrationEnd: "Fim das inscrições", evidenceExcerpt: "Trecho da evidência",
  certificateRequirements: evidenceFields.certificateRequirements,
} as const;

type Value = string | boolean | number | null;

export function comparePublication<K extends keyof Course>(course: Pick<Course, NoInfer<K> | "publishedData">, fields: Record<K, string>) {
  const snapshot = course.publishedData;
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return null;
  function scalar(value: unknown): Value {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
    return null;
  }
  return (Object.keys(fields) as K[]).flatMap((key) => {
    const published = scalar(snapshot[key]);
    const draft = scalar(course[key]);
    return draft === published ? [] : [{ key, label: fields[key], published, draft }];
  });
}

const codes: Record<string, Record<string, string>> = {
  modality: { ONLINE: "On-line", IN_PERSON: "Presencial", HYBRID: "Híbrida" },
  admissionMethod: { NONE: "Sem seleção", FIRST_COME: "Ordem de inscrição", LOTTERY: "Sorteio", UNKNOWN: "A confirmar",
    ENTRANCE_EXAM: "Prova de ingresso", TEST: "Teste", INTERVIEW: "Entrevista", CURRICULUM_REVIEW: "Análise curricular", OTHER: "Outro" },
  languageCode: languageLabels,
};

export function formatComparisonValue(key: keyof typeof detailPublicationFields, value: Value) {
  if (value === null || value === "") return "Não informado";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (key === "registrationEnd" && typeof value === "string") {
    const date = new Date(value);
    if (Number.isFinite(date.getTime())) return formatDateTime(date);
  }
  const labels = codes[key];
  if (labels) return Object.hasOwn(labels, value) ? labels[value] : "A confirmar";
  if (key === "workloadHours") return value + " h";
  return String(value);
}
