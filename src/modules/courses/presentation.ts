import { z } from "zod";
import { admissionLabel, registrationStatus, validOfficialUrl } from "./rules";
export const snapshotSchema = z.object({
  id: z.string(),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  institutionId: z.string(),
  knowledgeArea: z.string(),
  modality: z.enum(["ONLINE", "IN_PERSON", "HYBRID"]),
  free: z.literal(true),
  admissionMethod: z.enum(["NONE", "FIRST_COME", "LOTTERY"]),
  admissionAssessment: z.literal(false),
  lottery: z.boolean(),
  registrationStatus: z.enum([
    "UPCOMING",
    "OPEN",
    "CLOSING_SOON",
    "CONTINUOUS",
    "WAITLIST",
    "CLOSED",
    "SUSPENDED",
    "UNCONFIRMED",
  ]),
  continuousEnrollment: z.boolean(),
  registrationEnd: z.string().nullable(),
  registrationStart: z.string().nullable().optional(),
  workloadHours: z.number().nullable(),
  certificate: z.boolean().nullable(),
  minimumEducation: z.string().nullable(),
  courseAssessmentType: z.string(),
  certificateRequirements: z.string().nullable(),
  stateCode: z.string().nullable(),
  city: z.string().nullable(),
  officialUrl: z.url().refine(validOfficialUrl),
  evidenceExcerpt: z.string(),
  evidenceLocation: z.string().nullable(),
  verifiedAt: z.string(),
  demo: z.boolean(),
  description: z.string().default(""),
  summary: z.string().default(""),
});
export type PublishedRow = {
  publishedData: unknown;
  institution: string;
  sigla: string;
  sphere: string;
  source: string;
};
export function present(row: PublishedRow, now = new Date()) {
  const c = snapshotSchema.parse(row.publishedData);
  const status = registrationStatus(
    {
      ...c,
      registrationEnd: c.registrationEnd ? new Date(c.registrationEnd) : null,
      registrationStart: c.registrationStart
        ? new Date(c.registrationStart)
        : null,
    },
    now,
  );
  const date = (value: string) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(
      new Date(value),
    );
  const statuses = {
    UPCOMING: "Abre em breve",
    OPEN: "Inscrições abertas",
    CLOSING_SOON: "Últimas 48 horas",
    CONTINUOUS: "Fluxo contínuo",
    WAITLIST: "Lista de espera",
    CLOSED: "Encerrado",
    SUSPENDED: "Suspenso",
    UNCONFIRMED: "Informação a confirmar",
  };
  const areas = [
    "Tecnologia",
    "Comunicação",
    "Meio ambiente",
    "Gestão pública",
    "Dados",
    "Idiomas",
  ];
  return {
    id: c.id,
    title: c.title,
    slug: c.slug,
    institution: row.institution,
    sigla: row.sigla,
    sphere: row.sphere,
    source: row.source,
    area: c.knowledgeArea,
    mode: { ONLINE: "On-line", IN_PERSON: "Presencial", HYBRID: "Híbrido" }[
      c.modality
    ],
    art: Math.max(0, areas.indexOf(c.knowledgeArea)),
    status: statuses[status],
    entry: admissionLabel(c),
    certificate: c.certificate,
    hours: c.workloadHours,
    education: c.minimumEducation || "Não informada",
    assessment: c.courseAssessmentType,
    city: c.city || "Não informada",
    uf: c.stateCode || "Não informado",
    url: c.officialUrl,
    verified: date(c.verifiedAt),
    deadline:
      status === "CONTINUOUS"
        ? "Sem prazo final"
        : status === "UPCOMING" && c.registrationStart
          ? "Abre em " + date(c.registrationStart)
          : c.registrationEnd
            ? "Inscrições até " + date(c.registrationEnd)
            : "Prazo a confirmar",
    description: c.description,
    summary: c.summary,
    evidence: c.evidenceExcerpt,
    evidenceLocation: c.evidenceLocation || "Página oficial",
    certificateRequirements:
      c.certificateRequirements || "Confirme os critérios na fonte oficial.",
    demo: c.demo,
  };
}
