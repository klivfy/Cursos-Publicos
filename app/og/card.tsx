import { ImageResponse } from "next/og";
import { markBook, markRibbon } from "../../public/js/ui";

// Imagem de prévia de links (WhatsApp, redes sociais), 1200 x 630.
export function previewImage(title: string, detail: string) {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#f8f8ee", color: "#182f2b" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 40, color: "#173f32" }}>
          <svg width="72" height="72" viewBox="0 0 40 40" fill="none">
            <rect width="40" height="40" rx="9" fill="#126953" />
            <path d={markBook} fill="#fff" />
            <path d={markRibbon} stroke="#d3df8e" strokeWidth="2.5" />
          </svg>
          Curso Público
        </div>
        <div style={{ display: "flex", fontSize: title.length > 60 ? 56 : 72, lineHeight: 1.15 }}>
          {title.length > 110 ? title.slice(0, 109).trimEnd() + "…" : title}
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "#09664f" }}>{detail}</div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=3600" },
    },
  );
}
