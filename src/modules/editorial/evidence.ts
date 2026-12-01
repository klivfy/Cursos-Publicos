import { z } from "zod";
import { validOfficialUrl } from "../courses/rules";

export const evidenceFields = {
  title: "Título",
  platformName: "Plataforma",
  offeringInstitutionId: "Instituição ofertante",
  certifyingInstitutionId: "Instituição certificadora",
  languageCode: "Idioma",
  workloadHours: "Carga horária",
  officialUrl: "Página oficial",
  free: "Gratuidade do curso",
  modality: "Modalidade",
  admissionMethod: "Ingresso",
  admissionAssessment: "Avaliação de ingresso",
  lottery: "Sorteio",
  continuousEnrollment: "Fluxo de inscrições",
  registrationStatus: "Situação das inscrições",
  certificate: "Certificado",
  certificateFree: "Gratuidade da emissão",
  certificateRequirements: "Requisitos do certificado",
} as const;

export const reviewEvidenceSchema = z.array(z.object({
  fields: z.array(z.enum(evidenceFieldsKeys())).min(1).max(8)
    .refine((fields) => new Set(fields).size === fields.length),
  url: z.url().max(500).refine(validOfficialUrl),
  excerpt: z.string().trim().min(1).max(500),
  checkedOn: z.iso.date().refine((value) => value <= new Date().toISOString().slice(0, 10)),
}).strict()).max(20);

function evidenceFieldsKeys() {
  return Object.keys(evidenceFields) as [keyof typeof evidenceFields, ...Array<keyof typeof evidenceFields>];
}

export function readReviewEvidence(value: unknown) {
  const result = reviewEvidenceSchema.safeParse(value);
  return result.success ? result.data : [];
}

export function evidenceAfterEdit(
  evidence: unknown,
  before: Record<string, unknown>,
  patch: Record<string, unknown>,
) {
  return readReviewEvidence(evidence).flatMap((entry) => {
    const fields = entry.fields.filter((field) => !(field in patch) || patch[field] === before[field]);
    return fields.length ? [{ ...entry, fields }] : [];
  });
}

export const languageLabels: Record<string, string> = { pt: "Português", es: "Espanhol", en: "Inglês" };
