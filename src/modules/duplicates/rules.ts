export type DuplicateCourse = {
  externalId: string;
  sourceId: string;
  canonicalUrl?: string | null;
  officialUrl?: string | null;
  institutionId: string;
  title: string;
  languageCode?: string | null;
  workloadHours?: number | null;
  modality?: string | null;
  courseStart?: Date | null;
  registrationEnd?: Date | null;
  city?: string | null;
  stateCode?: string | null;
};
const words = (v: string) =>
  new Set(
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
export function duplicateScore(a: DuplicateCourse, b: DuplicateCourse) {
  if (a.languageCode && b.languageCode && a.languageCode !== b.languageCode)
    return { score: 0, reasons: ["Idiomas distintos"] };
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, reason: string) => {
    score += points;
    reasons.push(reason);
  };
  if (a.sourceId === b.sourceId && a.externalId === b.externalId)
    add(100, "Mesmo identificador na mesma fonte");
  if (a.canonicalUrl && a.canonicalUrl === b.canonicalUrl)
    add(100, "Mesma URL canônica");
  if (a.institutionId === b.institutionId) add(25, "Mesma instituição");
  const left = words(a.title),
    right = words(b.title),
    intersection = [...left].filter((w) => right.has(w)).length;
  const similarity = intersection / new Set([...left, ...right]).size;
  if (similarity >= 0.65)
    add(Math.round(similarity * 35), "Títulos semelhantes");
  if (a.workloadHours && a.workloadHours === b.workloadHours)
    add(10, "Mesma carga horária");
  if (a.modality && a.modality === b.modality) add(5, "Mesma modalidade");
  const ad = a.courseStart || a.registrationEnd,
    bd = b.courseStart || b.registrationEnd;
  if (ad && bd) {
    if (Math.abs(ad.getTime() - bd.getTime()) <= 30 * 86400000)
      add(15, "Datas próximas");
    else add(-50, "Edições em datas distintas");
  }
  if (a.city && a.city === b.city && a.stateCode === b.stateCode)
    add(5, "Mesma localidade");
  // Portal institucional comum is not evidence of the same offer.
  if (
    a.officialUrl &&
    a.officialUrl === b.officialUrl &&
    URL.canParse(a.officialUrl) &&
    new URL(a.officialUrl).pathname !== "/"
  )
    add(50, "Mesma página específica");
  if (a.modality && b.modality && a.modality !== b.modality)
    add(-20, "Modalidades distintas");
  return { score: Math.max(0, Math.min(100, score)), reasons };
}
