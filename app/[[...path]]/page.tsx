import { accountMailMode } from "../../src/modules/public-account/mail";
import { configuredSupabase } from "../../src/lib/supabase/config";
import type { Metadata } from "next";
import Script from "next/script";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { shell } from "../../public/js/shell";
import { gateUntilReady } from "../../public/js/ui";
import {
  catalogIndependentPages,
  home,
  detail,
  editorial,
  emptyPage,
  groupPage,
} from "../../public/js/pages";
import { catalog } from "../../public/js/catalog";
import { system } from "../../public/js/system";
import { privacyNotice } from "../../public/js/privacy";
import {
  demoAlertsAvailable,
  privacyController,
  privacyReportNotice,
  reportsAvailable,
} from "../../src/modules/privacy/config";
import {
  catalogQuery,
  publishedDetail,
  publishedGroup,
  type GroupKind,
} from "../../src/modules/courses/service";
import { publicCookie } from "../../src/modules/public-account/service";
import { pageMetadata, siteDescription, siteName, siteUrl } from "../../src/lib/site";
import { courseMetadata, courseStructuredData } from "../../src/modules/courses/sharing";
export const dynamic = "force-dynamic";
const sections = [
  "cursos",
  "favoritos",
  "alertas",
  "para-instituicoes",
  "privacidade",
  "acessibilidade",
  "design-system",
  "termos",
  "instituicoes",
  "areas",
];
const groupSections = ["instituicoes", "areas"];
type Props = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
// Título, descrição e se a página deve ficar fora dos buscadores.
const pages: Record<string, [string, string, boolean?]> = {
  cursos: ["Encontrar cursos", "Busque cursos gratuitos de instituições públicas por tema, instituição, modalidade e carga horária."],
  favoritos: ["Favoritos", "Os cursos que você salvou para consultar depois.", true],
  alertas: ["Alertas", "Acompanhe assuntos de cursos gratuitos."],
  "para-instituicoes": ["Para instituições", "Como manter claras as informações dos cursos da sua instituição."],
  privacidade: ["Privacidade", "Como o Curso Público trata dados pessoais e como exercer seus direitos."],
  acessibilidade: ["Acessibilidade", "Recursos de acessibilidade do Curso Público."],
  termos: ["Termos de Uso", "Condições de uso do Curso Público."],
  "design-system": ["Design system", "Componentes visuais do Curso Público.", true],
};
const detailFor = cache((slug: string) => publishedDetail(slug));
const groupFor = cache((kind: GroupKind, slug: string) => publishedGroup(kind, slug));
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [section, slug] = (await params).path || [];
  if (groupSections.includes(section) && slug) {
    const group = await groupFor(section as GroupKind, slug);
    if (!group) return {};
    const page = Number((await searchParams).p) || 1;
    return pageMetadata(
      `${group.title} | ${siteName}`,
      section === "areas"
        ? `${group.title} gratuitos de instituições públicas.`
        : `Cursos gratuitos oferecidos por ${group.title}.`,
      page > 1 ? `${group.path}?p=${page}` : group.path,
    );
  }
  if (section === "cursos" && slug) {
    const course = await detailFor(slug);
    return course ? courseMetadata(course) : {};
  }
  if (!section)
    return pageMetadata(`${siteName}: cursos gratuitos de instituições públicas`, siteDescription, "/");
  const page = pages[section];
  if (!page) return {};
  const [title, description, hidden] = page;
  return {
    ...pageMetadata(`${title} | ${siteName}`, description, `/${section}/`),
    ...(hidden && { robots: { index: false, follow: true } }),
  };
}
export default async function Page({ params, searchParams }: Props) {
  const path = (await params).path || [],
    [section, slug] = path;
  if (
    (section && !sections.includes(section)) ||
    path.length > 2 ||
    (slug && section !== "cursos" && !groupSections.includes(section)) ||
    (!slug && groupSections.includes(section))
  )
    notFound();
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const item of Array.isArray(value) ? value : value ? [value] : [])
      query.append(key, item);
  }
  const environment = process.env.APP_ENV || "development";
  const reportsEnabled = reportsAvailable();
  const alertsEnabled = demoAlertsAvailable();
  const channels = {
    institutionalContactEnabled:
      process.env.KLIVFY_INSTITUTIONAL_CONTACT_ENABLED === "true",
    supportEnabled: process.env.KLIVFY_SUPPORT_ENABLED === "true",
    showDemoContact: ["development", "staging", "test"].includes(environment),
  };
  let body: string;
  let structuredData: string | undefined;
  if (section === "cursos" && slug) {
    const item = await detailFor(slug);
    if (!item) notFound();
    const related = await catalogQuery(
      new URLSearchParams({ area: item.area }),
    );
    body = detail(item, related.items, [], reportsEnabled);
    structuredData = courseStructuredData(item, siteUrl());
  } else if (groupSections.includes(section)) {
    const group = await groupFor(section as GroupKind, slug);
    if (!group) notFound();
    const filters = new URLSearchParams(group.filters);
    filters.set("p", query.get("p") || "1");
    body = groupPage(group, await catalogQuery(filters), []);
  } else if (section === "favoritos")
    body = emptyPage(
      "Favoritos",
      "Carregando os cursos salvos neste navegador.",
    );
  else if (section === "cursos") {
    const result = await catalogQuery(query);
    body = catalog(result.items, [], query.toString(), result);
  } else if (section === "privacidade") {
    body = privacyNotice(
      privacyController(),
      reportsEnabled,
      privacyReportNotice(),
      { ...channels, alertsEnabled },
    );
  } else if (
    catalogIndependentPages.includes(section) ||
    (section === "alertas" && !alertsEnabled)
  ) {
    body = editorial(section, [], alertsEnabled, channels);
  } else {
    const result = await catalogQuery();
    body = !section
      ? home(
          result.items,
          [],
          result.summary,
          environment !== "production",
          alertsEnabled,
        )
      : section === "design-system"
        ? system(result.items)
        : editorial(section, result.items, alertsEnabled, channels);
  }
  const nonce = (await headers()).get("x-nonce") || undefined;
  return (
    <>
      {structuredData && (
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: structuredData }}
        />
      )}
      <div
        id="app"
        className="min-h-screen"
        data-environment={environment}
        data-account-cookie={String((await cookies()).has(publicCookie))}
        data-alerts={String(alertsEnabled)}
        data-reports={String(reportsEnabled)}
        dangerouslySetInnerHTML={{
          __html: gateUntilReady(
            shell(
              section,
              [],
              body,
              environment,
              channels.supportEnabled,
              accountMailMode() !== null || configuredSupabase() !== null,
              alertsEnabled,
            ),
          ),
        }}
      />
      <Script
        nonce={nonce}
        src="/js/main.js"
        type="module"
        strategy="afterInteractive"
      />
    </>
  );
}
