import { accountMailMode } from "../../src/modules/public-account/mail";
import { configuredSupabase } from "../../src/lib/supabase/config";
import Script from "next/script";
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
} from "../../src/modules/courses/service";
import { publicCookie } from "../../src/modules/public-account/service";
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
];
type Props = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export default async function Page({ params, searchParams }: Props) {
  const path = (await params).path || [],
    [section, slug] = path;
  if (
    (section && !sections.includes(section)) ||
    path.length > 2 ||
    (slug && section !== "cursos")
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
  if (section === "cursos" && slug) {
    const item = await publishedDetail(slug);
    if (!item) notFound();
    const related = await catalogQuery(
      new URLSearchParams({ area: item.area }),
    );
    body = detail(item, related.items, [], reportsEnabled);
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
