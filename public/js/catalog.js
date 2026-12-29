import { card, esc, icon, normalize, crumb } from "./ui.js";
import { cleanQuery, filterKeys, pageSize } from "./catalog-query.js";
export const groups = [
  [
    "Inscrição e ingresso",
    [
      ["status", "Inscrições abertas"],
      ["status", "Fluxo contínuo"],
      ["closing", "7"],
      ["entry", "Sem seleção"],
      ["entry", "Ordem de inscrição"],
      ["entry", "Seleção por sorteio"],
    ],
  ],
  ["Modalidade", ["On-line", "Presencial", "Híbrido"].map((v) => ["mode", v])],
  ["Área e instituição", []],
  ["Localidade", []],
  ["Requisitos e certificado", []],
];
export function matches(c, k, v) {
  if (k === "status" && v === "Inscrições abertas")
    return [
      "Inscrições abertas",
      "Fluxo contínuo",
      "Últimas 48 horas",
    ].includes(c.status);
  if (k === "hours") return c.hours <= Number(v);
  if (k === "certificate") return c.certificate;
  return String(c[k]) === v;
}
// Primeira, última, atual e vizinhas; o resto vira reticências.
export function pagination(page, pages, href) {
  if (pages < 2) return "";
  const shown = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  const numbers = [];
  let last = 0;
  for (const n of shown) {
    if (n - last === 2) numbers.push(last + 1);
    else if (n - last > 2) numbers.push(null);
    numbers.push(n);
    last = n;
  }
  const links = numbers
    .map((n) =>
      n === null
        ? '<span aria-hidden="true">…</span>'
        : `<a ${n === page ? 'aria-current="page"' : ""} aria-label="Página ${n}" href="${href(n)}">${n}</a>`,
    )
    .join("");
  return `<nav class="pagination" aria-label="Paginação">${page > 1 ? `<a rel="prev" href="${href(page - 1)}">Anterior</a>` : ""}${links}${page < pages ? `<a rel="next" href="${href(page + 1)}">Próxima</a>` : ""}</nav>`;
}
const chipLabel = (k, v) =>
  k === "hours" ? "Até " + v + " horas" : k === "closing" ? "Encerra nos próximos 7 dias" : v;
/** @param {object | null} server */
export function catalog(
  data,
  saved,
  query = globalThis.location?.search || "",
  server = null,
  interactive = false,
) {
  const params = cleanQuery(new URLSearchParams(query)),
    q = params.get("q") || "",
    pg = Number(params.get("p")) || 1;
  const unique = (field) =>
    (server
      ? server.facets.filter((f) => f.key === field).map((f) => f.value)
      : [...new Set(data.map((c) => c[field]))]
    ).map((v) => [field, v]);
  const sets = groups.map(([label, items], i) => [
    label,
    i === 2
      ? [...unique("area"), ...unique("sigla"), ...unique("sphere")]
      : i === 3
        ? [...unique("uf"), ...unique("city")]
        : i === 4
          ? [
              ["hours", "30"],
              ["certificate", "Com certificado"],
              ...unique("assessment"),
              ...unique("education"),
            ]
          : items,
  ]);
  const filters = [...params].filter(([k]) => filterKeys.includes(k));
  const results = server
    ? data
    : data.filter(
        (c) =>
          normalize(
            [c.title, c.area, c.institution, c.sigla].join(" "),
          ).includes(normalize(q)) &&
          [...new Set(filters.map(([k]) => k))].every((k) =>
            filters.some(([f, v]) => f === k && matches(c, k, v)),
          ),
      );
  if (params.get("sort") === "title")
    results.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
  if (params.get("sort") === "hours") results.sort((a, b) => a.hours - b.hours);
  const open = ["Inscrições abertas", "Fluxo contínuo", "Últimas 48 horas"];
  // No servidor a contagem é do catálogo inteiro, não do filtro ativo.
  const count = (k, v) =>
    server
      ? server.facets
          .filter(
            (f) =>
              f.key === k &&
              (k === "status" && v === open[0] ? open.includes(f.value) : f.value === v),
          )
          .reduce((sum, f) => sum + f.count, 0)
      : data.filter((c) => matches(c, k, v)).length;
  const option = (k, v) => {
    const n = count(k, v),
      checked = params.getAll(k).includes(v);
    const label =
      k === "hours" || k === "closing"
        ? chipLabel(k, v)
        : k === "assessment"
          ? "Avaliação · " + esc(v)
          : k === "education"
            ? "Escolaridade · " + esc(v)
            : esc(v);
    return `<label class="check"><input type="checkbox" name="${k}" value="${esc(v)}" ${checked ? "checked" : ""}${!n && !checked ? " disabled" : ""}>${label} <small>(${n})</small></label>`;
  };
  const link = (k, v, remove = false) => {
    const p = new URLSearchParams(params);
    if (k !== "p") p.delete("p");
    if (remove) p.delete(k, v);
    else p.set(k, v);
    return "/cursos/?" + esc(p);
  };
  const total = server ? server.total : results.length;
  const page = server
    ? server.page
    : Math.max(1, Math.min(pg, Math.ceil(total / pageSize)));
  const filterForm = `<form class="filterform"><div class="sectionhead"><h2>Filtros</h2><a href="/cursos/">Limpar filtros</a></div>${q ? `<input type="hidden" name="q" value="${esc(q)}">` : ""}${[
    "sort",
    "view",
  ]
    .filter((k) => params.has(k))
    .map(
      (k) => `<input type="hidden" name="${k}" value="${esc(params.get(k))}">`,
    )
    .join(
      "",
    )}${sets.map(([label, opts], i) => `<details ${i === 1 || opts.some(([k, v]) => params.getAll(k).includes(v)) ? "open" : ""}><summary>${label}</summary>${opts.map(([k, v]) => option(k, v)).join("")}</details>`).join("")}<button class="btn">Ver resultados</button></form>`;
  return `<div class="wrap page">${crumb("Cursos")}${"<h1>Encontrar cursos</h1>"}<form class="query" action="/cursos/"><label for="query">Buscar no catálogo</label><div class="searchbox">${icon("search")}<input id="query" name="q" value="${esc(q)}" placeholder="Busque por curso, tema ou instituição">${filters.map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join("")}<button class="btn">Buscar</button></div></form><div class="catalog"><aside>${filterForm}</aside><div><button class="outline mobilefilters" data-open="drawer"${interactive ? "" : " disabled data-js-only"}>${icon("filter")} Filtros (${filters.length})</button><dialog id="drawer" aria-label="Filtros do catálogo"><button class="close" data-close aria-label="Fechar filtros">${icon("close")}</button>${filterForm}</dialog><div class="activechips">${[...filters, ...(q ? [["q", q]] : [])].map(([k, v]) => `<a class="chip" href="${link(k, v, true)}" aria-label="Remover filtro ${esc(chipLabel(k, v))}">${esc(chipLabel(k, v))} ×</a>`).join("")}</div><div class="sectionhead results"><h2>${total} ${total === 1 ? "curso" : "cursos"}</h2><label>Ordenar por <select id="sort"><option value="">Inscrições abertas primeiro</option><option value="deadline" ${params.get("sort") === "deadline" ? "selected" : ""}>Prazo mais próximo</option><option value="title" ${params.get("sort") === "title" ? "selected" : ""}>Título</option><option value="hours" ${params.get("sort") === "hours" ? "selected" : ""}>Menor duração</option></select></label><a href="${link("view", params.get("view") === "lista" ? "cards" : "lista")}">${params.get("view") === "lista" ? "Ver cards" : "Lista compacta"}</a></div>${
    results.length
      ? `<div class="cards catcards ${params.get("view") === "lista" ? "compact" : ""}">${results
          .slice(server ? 0 : (page - 1) * pageSize, server ? pageSize : page * pageSize)
          .map((c) => card(c, saved.includes(c.slug)))
          .join(
            "",
          )}</div>${pagination(page, Math.ceil(total / pageSize), (n) => link("p", n))}`
      : `<section class="empty">${icon("search", 34)}<h2>Nenhum curso encontrado</h2><p>Tente outro tema ou remova um filtro para ampliar a busca.</p><a class="btn" href="/cursos/">Limpar filtros</a></section>`
  }</div></div></div>`;
}
