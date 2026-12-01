import { z } from "zod";
import { configuredSupabase } from "../../lib/supabase/config";

export type PublicAuthChannel = "email" | "phone";
const unavailable = { email: false, phone: false, signup: false };
const providerSettings = z.object({
  external: z.object({ email: z.boolean().optional(), phone: z.boolean().optional() }),
  disable_signup: z.boolean().optional(),
});

export async function publicAuthMethods() {
  const config = configuredSupabase();
  if (!config) return unavailable;

  const endpoint = new URL("/auth/v1/settings", config.NEXT_PUBLIC_SUPABASE_URL);
  try {
    const response = await fetch(endpoint, {
      headers: { apikey: config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(2500),
      redirect: "error",
    });
    if (!response.ok) return unavailable;
    const settings = providerSettings.safeParse(await response.json());
    if (!settings.success) return unavailable;
    return {
      email: settings.data.external.email === true && process.env.PUBLIC_AUTH_EMAIL !== "false",
      phone: settings.data.external.phone === true && process.env.PUBLIC_AUTH_PHONE !== "false",
      signup: settings.data.disable_signup === false,
    };
  } catch {
    return unavailable;
  }
}
