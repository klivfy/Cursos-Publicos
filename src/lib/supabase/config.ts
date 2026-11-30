import { z } from "zod";

const configuration = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export function supabaseConfig() {
  return configuration.parse(process.env);
}
