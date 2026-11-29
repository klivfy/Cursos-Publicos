import type { AdmissionMethod, RegistrationStatus } from "@prisma/client";
export type Eligibility = {
  free: boolean | null;
  officialUrl: string | null;
  institutionId: string;
  title: string;
  modality: string | null;
  admissionMethod: AdmissionMethod;
  admissionAssessment: boolean | null;
  lottery: boolean;
  evidenceExcerpt: string | null;
  verifiedAt: Date | null;
  sourceId: string;
  editorialStatus: string;
  registrationStart?: Date | null;
  registrationEnd?: Date | null;
};
export function admissionLabel(
  course: Pick<
    Eligibility,
    "admissionMethod" | "admissionAssessment" | "lottery"
  >,
) {
  if (course.lottery || course.admissionMethod === "LOTTERY")
    return "Seleção por sorteio";
  if (course.admissionMethod === "NONE" && course.admissionAssessment === false)
    return "Sem seleção";
  if (course.admissionMethod === "FIRST_COME") return "Ordem de inscrição";
  return "Informação a confirmar";
}
export function validOfficialUrl(value: string | null) {
  try {
    const u = new URL(value || "");
    return u.protocol === "https:" && !u.username && !u.password && !u.hash;
  } catch {
    return false;
  }
}
export function publicationErrors(c: Eligibility): string[] {
  const errors: string[] = [];
  if (c.free !== true) errors.push("Gratuidade não confirmada");
  if (!validOfficialUrl(c.officialUrl)) errors.push("URL oficial inválida");
  if (!c.title.trim() || !c.institutionId || !c.modality)
    errors.push("Identificação incompleta");
  if (
    !["NONE", "FIRST_COME", "LOTTERY"].includes(c.admissionMethod) ||
    c.admissionAssessment !== false
  )
    errors.push("Ingresso fora do escopo ou não confirmado");
  if (c.lottery !== (c.admissionMethod === "LOTTERY"))
    errors.push("Método de ingresso e indicação de sorteio divergentes");
  if (!c.evidenceExcerpt?.trim() || !c.sourceId || !c.verifiedAt)
    errors.push("Evidência e verificação obrigatórias");
  if (
    c.registrationStart &&
    c.registrationEnd &&
    c.registrationStart > c.registrationEnd
  )
    errors.push("Datas incoerentes");
  if (!["APPROVED", "PUBLISHED"].includes(c.editorialStatus))
    errors.push("Aprovação editorial necessária");
  return errors;
}
export function registrationStatus(
  c: {
    registrationStatus: RegistrationStatus;
    continuousEnrollment: boolean;
    registrationEnd: Date | null;
    registrationStart?: Date | null;
  },
  now = new Date(),
): RegistrationStatus {
  if (c.registrationStatus === "SUSPENDED") return "SUSPENDED";
  if (c.continuousEnrollment) return "CONTINUOUS";
  if (
    c.registrationStatus === "CLOSED" ||
    (c.registrationEnd && c.registrationEnd <= now)
  )
    return "CLOSED";
  if (c.registrationStart && c.registrationStart > now) return "UPCOMING";
  if (
    c.registrationEnd &&
    c.registrationEnd.getTime() - now.getTime() <= 48 * 3600000
  )
    return "CLOSING_SOON";
  if (c.registrationStatus === "CLOSING_SOON")
    return c.registrationEnd ? "OPEN" : "UNCONFIRMED";
  return c.registrationStatus;
}
