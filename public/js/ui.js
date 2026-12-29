// O HTML do servidor chega antes dos handlers de main.js; um clique nesses
// botões antes disso se perderia em silêncio. Marcados com data-js-only, eles
// ficam desabilitados até markReady() (main.js) habilitá-los. Só o servidor usa.
export const gateUntilReady = (html) =>
  html.replace(
    /<button(?=[^>]*\sdata-(?:fav|open|share)\b)(?![^>]*data-js-only)/g,
    "<button disabled data-js-only",
  );
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const paths = {
  book: "M3 5c4-1 7 0 9 2 2-2 5-3 9-2v14c-4-1-7 0-9 2-2-2-5-3-9-2z M12 7v14",
  search: "M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  heart:
    "M20.8 4.6c-2.3-2.2-6.2-1.7-8.8 1.3-2.6-3-6.5-3.5-8.8-1.3-2.5 2.4-2.2 6 .3 8.6L12 21l8.5-7.8c2.5-2.6 2.8-6.2.3-8.6z",
  monitor: "M3 4h18v13H3z M12 17v4 M8 21h8",
  cert: "M16 9a5 5 0 1 1-10 0 5 5 0 0 1 10 0 M8 14l-1 7 4-2 4 2-1-7",
  calendar: "M3 5h18v16H3z M7 2v6 M17 2v6 M3 11h18",
  check: "m4 12 5 5L20 6",
  pin: "M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0z M14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  bank: "M2 9l10-6 10 6z M4 21h16 M6 12v6 M12 12v6 M18 12v6",
  shield: "M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5z m-4 9 3 3 5-5",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2",
  menu: "M3 6h18 M3 12h18 M3 18h18",
  filter: "M3 7h18 M3 17h18 M8 4v6 M16 14v6",
  close: "m5 5 14 14 M19 5 5 19",
  lot: "M4 4h16v16H4z M8 8h1 M12 12h1 M16 16h1",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 10v7 M12 6v1",
  bell: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 3 4 0",
  external: "M13 3h8v8 M21 3l-11 11 M10 5H4v15h15v-7",
  compass: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M16 7l-3 7-6 3 3-7z",
};
export const icon = (key, size = 18) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key] || paths.book}"/></svg>`;
export const markBook = "M9 11v17l10 4V15zM22 15v17l9-5V10z";
export const markRibbon = "M12 7l8 4 9-5";
export const mark =
  `<svg aria-hidden="true" viewBox="0 0 40 40" width="36" height="36" fill="none"><rect width="40" height="40" rx="9" fill="#126953"/><path d="${markBook}" fill="#fff"/><path d="${markRibbon}" stroke="#d3df8e" stroke-width="2.5"/></svg>`;
export const brand = `<a class="brand" href="/">${mark}<span>Curso Público</span></a>`;
export const demo =
  "Catálogo de demonstração. As ofertas apresentadas nesta versão podem não representar inscrições reais ou atuais.";
export function readStoredFavorites() {
  try {
    const parsed = JSON.parse(localStorage.getItem("cp-favoritos") || "[]");
    return Array.isArray(parsed) ? parsed.filter((slug) => typeof slug === "string") : [];
  } catch {
    return [];
  }
}
export const normalize = (v) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const status = (c) =>
  `<span class="status s${["Fluxo contínuo", "Inscrições abertas", "Últimas 48 horas", "Abre em breve", "Encerrado", "Informação a confirmar", "Lista de espera", "Suspenso"].indexOf(c.status)}">${icon(c.status === "Últimas 48 horas" ? "clock" : c.status === "Informação a confirmar" ? "info" : "calendar", 14)}${c.status}</span>`;
export function safeCourse(c) {
  return Object.fromEntries(
    Object.entries(c).map(([key, value]) => [
      key,
      typeof value === "string" ? esc(value) : value,
    ]),
  );
}
export function card(c, saved) {
  c = safeCourse(c);
  return `<article class="course ${c.status === "Encerrado" ? "closed" : ""}"><div class="cover a${c.art}"><img alt="" src="/art/course-${c.art}.svg"><button class="fav" data-fav="${c.slug}" aria-label="${saved ? "Remover dos" : "Adicionar aos"} favoritos: ${c.title}" aria-pressed="${saved}">${icon("heart")}</button></div><div class="cardbody"><div class="states">${status(c)}<span class="due">${c.deadline}</span></div><h3><a href="/cursos/${c.slug}/">${c.title}</a></h3><small>${c.institution} · ${c.sigla}</small><div class="facts">${icon("monitor")}${c.mode}<i></i>${icon("clock")}${c.hours == null ? "Duração a confirmar" : c.hours + " h"}<i></i>${c.certificate == null ? "Certificado a confirmar" : c.certificate ? "Com certificado" : "Sem certificado"}</div><div class="entry ${c.entry === "Seleção por sorteio" ? "draw" : ""}">${icon(c.entry === "Seleção por sorteio" ? "lot" : "check")}${c.entry}</div><div class="meta">${c.area} · ${c.sphere} · ${c.city}</div><footer><span class="meta">Verificado em ${c.verified}</span><a href="/cursos/${c.slug}/">Ver detalhes</a></footer></div></article>`;
}
export const select = (name, label, options, selected = "") =>
  `<label>${label}<select name="${name}">${options.map((v) => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
export const crumb = (label) =>
  `<p class="crumb"><a href="/">Início</a>　/　${label}</p>`;
export const tag = (s) => `<span class="eyebrow"><b></b>${s}</span>`;

// Endereço de uma instituição ou área: "Gestão pública" vira "gestao-publica".
export const slugify = (v) =>
  normalize(String(v)).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
