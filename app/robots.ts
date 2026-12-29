import { siteUrl } from "../src/lib/site";
export const dynamic = "force-dynamic";
export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        disallow:
          process.env.APP_ENV === "production" ? ["/admin/", "/api/", "/conta/"] : ["/"],
      },
    ],
    ...(process.env.APP_ENV === "production" && {
      sitemap: new URL("/sitemap.xml", siteUrl()).href,
    }),
  };
}
