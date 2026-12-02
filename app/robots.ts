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
  };
}
