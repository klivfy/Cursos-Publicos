import type { AdmissionMethod, RegistrationStatus } from "@prisma/client";
export type Eligibility = {
  free: boolean | null;
  officialUrl: string | null;
  institutionId: string;
  title: string;
  slug?: string;
  workloadHours?: number | null;
  modality: string | null;
  admissionMethod: AdmissionMethod;
  admissionAssessment: boolean | null;
  lottery: boolean;
  certificate: boolean | null;
  certificateFree?: boolean | null;
  demo: boolean;
  evidenceExcerpt: string | null;
  verifiedAt: Date | null;
  sourceId: string;
  editorialStatus: string;
  registrationStart?: Date | null;
  registrationEnd?: Date | null;
  courseStart?: Date | null;
  courseEnd?: Date | null;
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
const publicationMessages = {
  free: "Gratuidade não confirmada",
  officialUrl: "Informe uma URL oficial HTTPS, sem credenciais ou fragmento",
  title: "Título obrigatório",
  slug: "Identificador público do curso inválido",
  workloadHours: "Carga horária deve ser um número inteiro entre 1 e 10.000",
  institutionId: "Instituição obrigatória",
  modality: "Modalidade não confirmada",
  admissionMethod: "Ingresso fora do escopo ou não confirmado",
  lottery: "Método de ingresso e indicação de sorteio divergentes",
  certificate: "Certificado não confirmado",
  certificateFree: "Gratuidade da emissão do certificado não confirmada",
  certificateFee: "A emissão do certificado tem custo",
  evidenceExcerpt: "Informe o trecho de evidência da oferta",
  sourceId: "Fonte da oferta obrigatória",
  verifiedAt: "Informe uma data de verificação válida e não futura",
  registrationDates: "O início das inscrições deve anteceder o encerramento",
  courseDates: "O início do curso deve anteceder o fim",
  editorialStatus: "Aprovação editorial necessária",
} as const;

export type PublicationField = keyof typeof publicationMessages;

function invalidPeriod(start?: Date | null, end?: Date | null) {
  return (
    (start != null && !Number.isFinite(start.getTime())) ||
    (end != null && !Number.isFinite(end.getTime())) ||
    (start != null && end != null && start > end)
  );
}

export function publicationIssues(
  c: Eligibility,
  {
    requireApproval = true,
    requireFreeCertificate = true,
    now = new Date(),
  }: {
    requireApproval?: boolean;
    requireFreeCertificate?: boolean;
    now?: Date;
  } = {},
) {
  const fields: PublicationField[] = [];
  if (c.free !== true) fields.push("free");
  if (!validOfficialUrl(c.officialUrl)) fields.push("officialUrl");
  if (!c.title.trim()) fields.push("title");
  if (c.slug !== undefined && !/^[a-z0-9-]+$/.test(c.slug)) fields.push("slug");
  if (
    c.workloadHours != null &&
    (!Number.isInteger(c.workloadHours) || c.workloadHours < 1 || c.workloadHours > 10000)
  )
    fields.push("workloadHours");
  if (!c.institutionId.trim()) fields.push("institutionId");
  if (!c.modality || !["ONLINE", "IN_PERSON", "HYBRID"].includes(c.modality))
    fields.push("modality");
  if (
    !["NONE", "FIRST_COME", "LOTTERY"].includes(c.admissionMethod) ||
    c.admissionAssessment !== false
  )
    fields.push("admissionMethod");
  if (c.lottery !== (c.admissionMethod === "LOTTERY"))
    fields.push("lottery");
  if (requireFreeCertificate && !c.demo) {
    if (c.certificate !== true) fields.push("certificate");
    if (c.certificateFree !== true)
      fields.push(c.certificateFree === false ? "certificateFee" : "certificateFree");
  }
  if (!c.evidenceExcerpt?.trim()) fields.push("evidenceExcerpt");
  if (!c.sourceId.trim()) fields.push("sourceId");
  if (
    !c.verifiedAt ||
    !Number.isFinite(c.verifiedAt.getTime()) ||
    c.verifiedAt > now
  )
    fields.push("verifiedAt");
  if (invalidPeriod(c.registrationStart, c.registrationEnd))
    fields.push("registrationDates");
  if (invalidPeriod(c.courseStart, c.courseEnd)) fields.push("courseDates");
  if (requireApproval && !["APPROVED", "PUBLISHED"].includes(c.editorialStatus))
    fields.push("editorialStatus");
  return fields.map((field) => ({ field, message: publicationMessages[field] }));
}

export function publicationErrors(c: Eligibility): string[] {
  return publicationIssues(c).map(({ message }) => message);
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
