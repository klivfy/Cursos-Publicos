import type { MetadataRoute } from "next";
import { siteUrl } from "../src/lib/site";
import { publishedGroupPaths, publishedSitemap } from "../src/modules/courses/service";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const pages = ["", "cursos/", "como-funciona/", "para-instituicoes/", "acessibilidade/", "privacidade/", "termos/"];
  return [
    ...[...pages, ...(await publishedGroupPaths())].map((page) => ({ url: new URL(page, base).href })),
    ...(await publishedSitemap()).map(({ slug, publishedAt }) => ({
      url: new URL(`cursos/${slug}/`, base).href,
      ...(publishedAt && { lastModified: publishedAt }),
    })),
  ];
}
