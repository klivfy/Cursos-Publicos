import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseConfig } from "./src/lib/supabase/config";

export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/^https:\/\//, "");
  const supabaseConnect = supabaseHost
    ? `https://${supabaseHost} wss://${supabaseHost}`
    : "";
  const policy = `default-src 'self'; script-src 'self' 'nonce-${nonce}' ${process.env.NODE_ENV === "development" ? "'unsafe-eval'" : ""}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ${supabaseConnect}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`;
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const next = () => {
    const response = NextResponse.next({ request: { headers } });
    response.headers.set("Content-Security-Policy", policy);
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set(
      "Referrer-Policy",
      request.nextUrl.pathname.startsWith("/alertas/") ||
        request.nextUrl.pathname.startsWith("/conta/confirmar") ||
        request.nextUrl.pathname.startsWith("/conta/redefinir")
        ? "no-referrer"
        : "strict-origin-when-cross-origin",
    );
    response.headers.set(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    if (
      process.env.APP_ENV !== "production" ||
      request.nextUrl.pathname.startsWith("/admin")
    )
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
    if (
      request.nextUrl.pathname.startsWith("/api") ||
      request.nextUrl.pathname.startsWith("/admin") ||
      request.nextUrl.pathname.startsWith("/conta")
    )
      response.headers.set("Cache-Control", "no-store");
    return response;
  };

  const hasUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const hasKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  if (!hasUrl && !hasKey) return next();

  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } =
    supabaseConfig();
  let response = next();
  const supabase = createServerClient(
    NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          headers.set("cookie", request.cookies.toString());
          response = next();
          for (const { name, value, options } of cookiesToSet)
            response.cookies.set(name, value, options);
        },
      },
    },
  );
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|art/|style.css|inter.woff2|js/).*)",
  ],
};
