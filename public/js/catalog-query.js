// Cursos por página no catálogo e nas páginas por instituição e área.
export const pageSize = 12;

export const filterKeys = [
  "status",
  "entry",
  "mode",
  "area",
  "sigla",
  "sphere",
  "uf",
  "city",
  "hours",
  "certificate",
  "assessment",
  "education",
  "closing",
];
const rules = {
  p: (v) => /^\d{1,6}$/.test(v) && Number(v) >= 1,
  sort: (v) => v === "title" || v === "hours" || v === "deadline",
  closing: (v) => v === "7",
  view: (v) => v === "lista" || v === "cards",
  hours: (v) => /^\d{1,5}$/.test(v) && Number(v) >= 1 && Number(v) <= 10000,
};

// Links compartilhados chegam com parâmetros de campanha e valores digitados à
// mão. O que o catálogo não reconhece é ignorado em vez de virar erro.
export function cleanQuery(params) {
  const clean = new URLSearchParams();
  const text = (v) => v.replaceAll("\0", "");
  const q = text(params.get("q") || "").slice(0, 100);
  if (q) clean.set("q", q);
  for (const [key, valid] of Object.entries(rules)) {
    const value = params.get(key);
    if (!filterKeys.includes(key) && value && valid(value)) clean.set(key, value);
  }
  for (const key of filterKeys) {
    const values = params
      .getAll(key)
      .map(text)
      .filter((v) => v && v.length <= 150 && (!rules[key] || rules[key](v)))
      .slice(0, key === "hours" ? 1 : 12);
    for (const value of values) clean.append(key, value);
  }
  return clean;
}

const stopWords = new Set(
  "a o as os e de da do das dos em na no com para por curso cursos".split(" "),
);

// Cada palavra é procurada separadamente; artigos, preposições e "curso" não
// restringem o resultado.
export function searchWords(q) {
  return q
    .normalize("NFC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter((word) => word && !stopWords.has(word.normalize("NFD").replace(/\p{M}/gu, "")));
}
