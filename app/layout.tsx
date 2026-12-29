import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata, siteDescription, siteName, siteUrl } from "../src/lib/site";
import "./tailwind.css";
export function generateMetadata(): Metadata {
  return {
    metadataBase: siteUrl(),
    ...pageMetadata(siteName, siteDescription, "./"),
  };
}
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="stylesheet" href="/style.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
