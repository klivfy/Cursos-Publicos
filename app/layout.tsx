import type { ReactNode } from "react";
import "./tailwind.css";
export const metadata = {
  title: "Curso Público",
  description:
    "Encontre cursos gratuitos de instituições públicas brasileiras.",
};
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
