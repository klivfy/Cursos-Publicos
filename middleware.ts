import { NextResponse, type NextRequest } from "next/server";
import { configuredSupabase } from "./src/lib/supabase/config";

export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const authConfig = configuredSupabase();
  const pathname = request.nextUrl.pathname;
  const accountRoute = pathname === "/conta" || pathname.startsWith("/conta/");
  const accountApi = pathname.startsWith("/api/conta/");
  const supabaseOrigin = authConfig ? new URL(authConfig.NEXT_PUBLIC_SUPABASE_URL).origin : "";
  const supabaseConnect = supabaseOrigin
    ? `${supabaseOrigin} ${supabaseOrigin.replace(/^http/, "ws")}`
    : "";
  const policy = `default-src 'self'; script-src 'self' 'nonce-${nonce}' ${process.env.NODE_ENV === "development" ? "'unsafe-eval'" : ""}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ${supabaseConnect}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`;
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set(
    "Referrer-Policy",
    pathname.startsWith("/alertas/") ||
      pathname.startsWith("/conta/confirmar") ||
      pathname.startsWith("/conta/redefinir") ||
      pathname.startsWith("/admin/redefinir-senha") ||
      pathname.startsWith("/auth/callback")
      ? "no-referrer"
      : "strict-origin-when-cross-origin",
  );
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  if (
    process.env.APP_ENV !== "production" ||
    pathname.startsWith("/admin") || accountRoute || accountApi
  )
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/conta") ||
    pathname.startsWith("/auth/")
  )
    response.headers.set("Cache-Control", "no-store");
  if (accountRoute || accountApi)
    response.headers.set("Cache-Control", "private, no-store");

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|art/|style.css|inter.woff2|js/).*)",
  ],
};
