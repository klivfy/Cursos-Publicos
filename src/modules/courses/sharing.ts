import { pageMetadata, siteName } from "../../lib/site";
import type { present } from "./presentation";

type PublicCourse = NonNullable<ReturnType<typeof present>>;

function clip(text: string, limit: number) {
  return text.length <= limit ? text : text.slice(0, limit - 1).trimEnd() + "…";
}

export function courseMetadata(course: PublicCourse) {
  const facts = [
    `Curso gratuito ${course.mode.toLowerCase()} de ${course.institution}`,
    course.hours == null ? null : `${course.hours} horas`,
  ].filter(Boolean).join(", ");
  return pageMetadata(
    `${course.title} | ${siteName}`,
    clip([facts + ".", course.summary].filter(Boolean).join(" "), 200),
    `/cursos/${course.slug}/`,
    `/og/${course.slug}/`,
  );
}

// Dados estruturados de curso (schema.org) para buscadores.
export function courseStructuredData(course: PublicCourse, base: URL) {
  const mode = { "On-line": "Online", Presencial: "Onsite", Híbrido: "Blended" }[course.mode!];
  const data = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description: course.description || course.summary || course.title,
    url: new URL(`/cursos/${course.slug}/`, base).href,
    provider: { "@type": "Organization", name: course.institution },
    isAccessibleForFree: true,
    offers: { "@type": "Offer", category: "Free", price: 0, priceCurrency: "BRL" },
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: mode,
      ...(course.hours != null && { courseWorkload: `PT${course.hours}H` }),
    },
  };
  // "<" escapado: um título com "</script>" não pode encerrar o bloco.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
