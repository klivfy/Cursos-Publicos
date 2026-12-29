import type { Metadata } from "next";

export const siteName = "Curso Público";
export const siteDescription =
  "Descubra cursos gratuitos oferecidos por instituições públicas.";

// APP_BASE_URL é o endereço público; VERCEL_URL cobre os previews, que não o definem.
export function siteUrl() {
  return new URL(
    process.env.APP_BASE_URL ||
      (process.env.VERCEL_URL
        ? "https://" + process.env.VERCEL_URL
        : "http://localhost:3000"),
  );
}

// O Next substitui o objeto openGraph inteiro em cada página, por isso ele vem completo.
export function pageMetadata(
  title: string,
  description: string,
  path: string,
  image = "/og/",
): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      siteName,
      locale: "pt_BR",
      type: "website",
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
