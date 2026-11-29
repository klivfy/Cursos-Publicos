import { shell } from "./shell.js";
import { brand, icon, card, crumb, demo } from "./ui.js";
import { catalog } from "./catalog.js";
import {
  catalogIndependentPages,
  home,
  detail,
  editorial,
  emptyPage,
} from "./pages.js";
import { bindForms } from "./forms.js";
import { system, stateView } from "./system.js";
const root = document.querySelector("#app"),
  parts = location.pathname.split("/").filter(Boolean),
  [path, slug] = parts,
  alertsEnabled = root.dataset.alerts !== "false",
  reportsEnabled = root.dataset.reports !== "false";
let saved = [];
try {
  const parsed = JSON.parse(localStorage.getItem("cp-favoritos") || "[]");
  if (Array.isArray(parsed))
    saved = parsed.filter((s) => typeof s === "string");
} catch {}
if (!root.querySelector("main"))
  root.innerHTML = shell(
    path,
    saved,
    '<div class="skeleton" role="status">Carregando cursos…</div>',
  );
root.querySelector(".count").textContent = saved.length;
const main = document.querySelector("main");
let data = [];
let envelope = null;
function favorites() {
  const items = data.filter((c) => saved.includes(c.slug));
  if (!saved.length)
    return emptyPage(
      "Você ainda não salvou nenhum curso.",
      "Use o coração nos cursos que quiser consultar depois.",
    );
  const interests = [...new Set(items.map((c) => c.area))].join(", ");
  return `<div class="wrap page">${crumb("Favoritos")}<h1>Favoritos</h1><p>${items.length ? "Seus cursos salvos neste navegador." : "Os cursos salvos estão indisponíveis."}</p>${alertsEnabled && interests ? `<a class="outline" href="/alertas/?tema=${encodeURIComponent(interests)}">Criar alerta com esses interesses</a>` : ""}<button type="button" class="outline" data-clear-favorites>Apagar todos os favoritos</button><div class="cards spaced">${items.map((c) => card(c, true)).join("")}</div></div>`;
}
function render(updateMarkup = true) {
  if (updateMarkup)
    main.innerHTML = !path
      ? home(
          data,
          saved,
          envelope?.summary,
          root.dataset.environment !== "production",
          alertsEnabled,
        )
      : path === "cursos"
        ? slug
          ? detail(
              data.find((c) => c.slug === slug),
              data,
              saved,
              reportsEnabled,
            )
          : catalog(data, saved, location.search, envelope)
        : path === "favoritos"
          ? favorites()
          : path === "design-system"
            ? system(data)
            : [
                  "como-funciona",
                  "para-instituicoes",
                  "acessibilidade",
                  "alertas",
                  "termos",
                ].includes(path)
              ? editorial(path, data, alertsEnabled)
              : emptyPage(
                  "Página indisponível",
                  "Volte ao catálogo para continuar.",
                );
  document.title =
    (main.querySelector("h1")?.textContent || "Cursos") + " | Curso Público";
  bindForms();
  const sort = document.querySelector("#sort");
  if (sort)
    sort.onchange = () => {
      const u = new URL(location.href);
      u.searchParams.set("sort", sort.value);
      u.searchParams.delete("p");
      location.assign(u);
    };
  const scenario = document.querySelector('[name="scenario"]');
  if (scenario)
    scenario.onchange = () =>
      (document.querySelector("#scenario").innerHTML = stateView(
        scenario.value,
      ));
}
let timer;
function notify(s) {
  const el = document.querySelector("#toast");
  el.textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => (el.textContent = ""), 3000);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.open) {
    const d = document.getElementById(b.dataset.open);
    d.showModal();
    d.querySelector("button")?.focus();
  }
  if (b.hasAttribute("data-close")) b.closest("dialog").close();
  if (b.hasAttribute("data-tip")) {
    const t = document.getElementById("tip");
    t.hidden = !t.hidden;
    b.setAttribute("aria-expanded", String(!t.hidden));
  }
  if (b.dataset.example)
    document.querySelector("#controlmsg").textContent =
      "Estado demonstrado: " + b.dataset.example;
  if (b.hasAttribute("data-clear-favorites")) {
    try {
      localStorage.removeItem("cp-favoritos");
      saved = [];
      root.querySelector(".count").textContent = "0";
      render();
      main.querySelector(".btn")?.focus();
      notify("Favoritos apagados deste navegador.");
    } catch {
      notify("Não foi possível apagar os favoritos neste navegador.");
    }
  }
  if (b.dataset.fav) {
    const id = b.dataset.fav,
      on = !saved.includes(id);
    saved = on ? [...saved, id] : saved.filter((s) => s !== id);
    let stored = true;
    try {
      localStorage.setItem("cp-favoritos", JSON.stringify(saved));
    } catch {
      stored = false;
    }
    document.querySelector(".count").textContent = saved.length;
    if (path === "favoritos") {
      render();
      (main.querySelector("[data-fav]") || main.querySelector(".btn"))?.focus();
    } else {
      b.setAttribute("aria-pressed", String(on));
      const c = data.find((c) => c.slug === id);
      b.setAttribute(
        "aria-label",
        (on ? "Remover dos" : "Adicionar aos") +
          " favoritos: " +
          (c?.title || document.querySelector("h1")?.textContent || "curso"),
      );
      if (!b.classList.contains("fav"))
        b.innerHTML =
          icon("heart") +
          " " +
          (on ? "Remover dos favoritos" : "Salvar nos favoritos");
    }
    notify(
      (on
        ? "Curso adicionado aos favoritos."
        : "Curso removido dos favoritos.") +
        (stored ? "" : " Salvo apenas nesta sessão."),
    );
  }
});
async function load() {
  try {
    const url =
      path === "favoritos"
        ? "/api/courses/?" +
          saved
            .slice(0, 100)
            .map((slug) => "saved=" + encodeURIComponent(slug))
            .join("&")
        : path === "cursos" && slug
          ? "/api/courses/" + encodeURIComponent(slug) + "/"
          : "/api/courses/" + (path === "cursos" ? location.search : "");
    const r = await fetch(url);
    if (!r.ok) throw Error();
    envelope = await r.json();
    data = path === "favoritos" && !saved.length ? [] : envelope.items;
    const dynamicPage =
      path === "favoritos" ||
      (!!location.search && ["cursos", "alertas"].includes(path));
    render(
      dynamicPage ||
        !!main.querySelector("#retry") ||
        !main.querySelector("h1"),
    );
    for (const button of main.querySelectorAll("[data-fav]")) {
      if (!saved.includes(button.dataset.fav)) continue;
      button.setAttribute("aria-pressed", "true");
      const course = data.find((item) => item.slug === button.dataset.fav);
      if (course)
        button.setAttribute(
          "aria-label",
          "Remover dos favoritos: " + course.title,
        );
      if (!button.classList.contains("fav"))
        button.innerHTML = icon("heart") + " Remover dos favoritos";
    }
    root.dataset.ready = "true";
  } catch {
    main.innerHTML =
      '<div class="wrap page"><h1>Não foi possível carregar os cursos</h1><p>Confira sua conexão e tente novamente.</p><button class="btn" id="retry">Tentar novamente</button></div>';
    document.querySelector("#retry").onclick = load;
  }
}
if (
  path === "privacidade" ||
  (catalogIndependentPages.includes(path) && main.querySelector("h1")) ||
  (path === "alertas" && !alertsEnabled)
) {
  render(false);
  root.dataset.ready = "true";
} else load();
