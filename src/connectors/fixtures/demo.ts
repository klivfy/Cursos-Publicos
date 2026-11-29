import { z } from "zod";
import {
  Prisma,
  Modality,
  AdmissionMethod,
  RegistrationStatus,
} from "@prisma/client";
import { digest } from "../../lib/security";
const text = z.string().max(500);
export const demoSchema = z.object({
  title: text,
  slug: text.regex(/^[a-z0-9-]+$/),
  institution: text,
  sigla: text,
  url: z.union([z.url(), z.literal("")]),
  area: text,
  mode: z.enum(["On-line", "Presencial", "Híbrido"]),
  sphere: z.enum(["Federal", "Estadual", "Municipal"]),
  status: text,
  entry: z.enum(["Sem seleção", "Ordem de inscrição", "Seleção por sorteio"]),
  hours: z.number().int().positive(),
  certificate: z.boolean(),
  education: text,
  assessment: text,
  city: text,
  uf: text,
  verified: text,
  deadline: text,
  art: z.number().int().min(0).max(5),
});

export function normalizeDemo(
  input: unknown,
  sourceId: string,
  institutionId: string,
): Prisma.CourseUncheckedCreateInput {
  const row = demoSchema.parse(input);
  const status: Record<string, RegistrationStatus> = {
    "Fluxo contínuo": "CONTINUOUS",
    "Inscrições abertas": "OPEN",
    "Últimas 48 horas": "CLOSING_SOON",
    "Abre em breve": "UPCOMING",
    Encerrado: "CLOSED",
    "Informação a confirmar": "UNCONFIRMED",
  };
  const warnings = row.url
    ? []
    : ["URL ausente na fixture; revisão obrigatória"];

  const data: Prisma.CourseUncheckedCreateInput = {
    institutionId: institutionId,
    sourceId: sourceId,
    externalId: row.slug,
    title: row.title,
    slug: row.slug,
    knowledgeArea: row.area,
    modality: (
      {
        "On-line": "ONLINE",
        Presencial: "IN_PERSON",
        Híbrido: "HYBRID",
      } as const
    )[row.mode] as Modality,
    free: true,
    admissionMethod: (
      {
        "Sem seleção": "NONE",
        "Ordem de inscrição": "FIRST_COME",
        "Seleção por sorteio": "LOTTERY",
      } as const
    )[row.entry] as AdmissionMethod,
    admissionAssessment: false,
    lottery: row.entry === "Seleção por sorteio",
    registrationStatus: status[row.status],
    continuousEnrollment: row.status === "Fluxo contínuo",
    registrationEnd:
      row.status === "Fluxo contínuo"
        ? null
        : new Date(
            row.status === "Encerrado"
              ? "2026-11-20T23:59:59-03:00"
              : row.status === "Últimas 48 horas"
                ? "2026-11-28T00:00:00-03:00"
                : "2026-12-18T23:59:59-03:00",
          ),
    registrationStart:
      row.status === "Abre em breve"
        ? new Date("2026-12-05T00:00:00-03:00")
        : null,
    workloadHours: row.hours,
    certificate: row.certificate,
    minimumEducation: row.education,
    courseAssessmentType: row.assessment,
    stateCode: row.uf,
    city: row.city,
    officialUrl: row.url || null,
    canonicalUrl: null,
    evidenceExcerpt: "Exemplo fictício. " + row.entry,
    evidenceLocation: "public/cursos.json#" + row.slug,
    verifiedAt: new Date("2026-11-26T03:00:00Z"),
    editorialStatus: "IN_REVIEW",
    demo: true,
    contentHash: "",
    warnings,
  };
  data.contentHash = digest(JSON.stringify(data));
  return data;
}
