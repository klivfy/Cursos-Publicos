import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { configuredSupabase } from "../../src/lib/supabase/config";
import { demoAlertsAvailable } from "../../src/modules/privacy/config";
import { accountMailMode } from "../../src/modules/public-account/mail";
import { publicCookie } from "../../src/modules/public-account/service";
import { SiteChrome } from "./chrome";

// Cabeçalho e rodapé do site para as páginas escritas em React.
export async function PublicChrome({ section, children }: { section: string; children: ReactNode }) {
  return (
    <SiteChrome section={section} environment={process.env.APP_ENV || "development"}
      supportEnabled={process.env.KLIVFY_SUPPORT_ENABLED === "true"}
      accountsEnabled={accountMailMode() !== null || configuredSupabase() !== null}
      alertsEnabled={demoAlertsAvailable()}
      accountCookie={(await cookies()).has(publicCookie)}>
      {children}
    </SiteChrome>
  );
}
