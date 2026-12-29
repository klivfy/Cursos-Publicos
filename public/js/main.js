import { shell } from "./shell.js";
import { brand, icon, card, crumb, demo, readStoredFavorites } from "./ui.js";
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
let localFavorites = readStoredFavorites();
let saved = localFavorites;
let accountCsrf;
let accountPending = root.dataset.accountCookie === "true";
let saving = false;
if (!root.querySelector("main"))
  root.innerHTML = shell(
    path,
    saved,
    '<div class="skeleton" role="status">Carregando cursos…</div>',
    root.dataset.environment,
    false,
    undefined,
    alertsEnabled,
  );
updateFavoriteCount();
const main = document.querySelector("main");
let data = [];
let envelope = null;
function favorites() {
  const items = data.filter((c) => saved.includes(c.slug));
  const canImport = accountCsrf && localFavoritesToCopy().length > 0;
  if (!saved.length && !canImport)
    return emptyPage(
      "Você ainda não salvou nenhum curso.",
      "Use o coração nos cursos que quiser consultar depois.",
    );
  const interests = [...new Set(items.map((c) => c.area))].join(", ");
  const description = !saved.length ? "Sua conta ainda não tem favoritos."
    : !items.length ? "Os cursos salvos estão indisponíveis."
    : accountCsrf ? "Seus cursos salvos na conta." : "Seus cursos salvos neste navegador.";
  return `<div class="wrap page">${crumb("Favoritos")}<h1 tabindex="-1">Favoritos</h1><p>${description}</p>${canImport ? '<button type="button" class="outline" data-import-favorites>Copiar favoritos deste navegador para a conta</button>' : ""}${alertsEnabled && interests ? `<a class="outline" href="/alertas/?tema=${encodeURIComponent(interests)}">Criar alerta com esses interesses</a>` : ""}${saved.length ? '<button type="button" class="outline" data-clear-favorites>Apagar todos os favoritos</button>' : ""}<div class="cards spaced">${items.map((c) => card(c, true)).join("")}</div></div>`;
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
          : catalog(data, saved, location.search, envelope, true)
        : path === "favoritos"
          ? favorites()
          : path === "design-system"
            ? system(data)
            : [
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
  // Página aproveitada do servidor mantém o título que veio com ela.
  if (updateMarkup)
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
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.hasAttribute("data-share")) await share();
  if (b.hasAttribute("data-undo-favorites")) await undoClear();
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
  const clear = b.hasAttribute("data-clear-favorites");
  const copy = b.hasAttribute("data-import-favorites");
  if ((clear || copy || b.dataset.fav) && accountPending) {
    notify("Ainda não foi possível carregar os favoritos da conta. Recarregue a página para tentar novamente.");
    return;
  }
  if (accountCsrf && (clear || copy || b.dataset.fav)) {
    const slug = b.dataset.fav;
    const slugs = copy ? localFavoritesToCopy() : [];
    if (slugs.length > 100) {
      notify("A conta pode guardar até 100 cursos favoritos. Reduza a lista neste navegador antes de copiar.");
      return;
    }
    const command = clear ? { action: "clear" }
      : copy ? { action: "import", slugs }
      : { action: "set", slug, saved: !saved.includes(slug) };
    const previous = saved;
    await saveAccountFavorites(command);
    if (clear && !saved.length) offerUndo(previous);
    return;
  }
  if (b.hasAttribute("data-clear-favorites")) {
    try {
      const previous = saved;
      localStorage.removeItem("cp-favoritos");
      saved = localFavorites = [];
      updateFavoriteCount();
      render();
      offerUndo(previous);
    } catch {
      notify("Não foi possível apagar os favoritos neste navegador.");
    }
  }
  if (b.dataset.fav) {
    const id = b.dataset.fav,
      on = !saved.includes(id);
    saved = localFavorites = on ? [...saved, id] : saved.filter((s) => s !== id);
    let stored = true;
    try {
      localStorage.setItem("cp-favoritos", JSON.stringify(saved));
    } catch {
      stored = false;
    }
    updateFavoriteCount();
    if (path === "favoritos") {
      render();
      (main.querySelector("[data-fav]") || main.querySelector(".btn"))?.focus();
    } else {
      updateFavoriteButton(b, on);
    }
    notify(
      (on
        ? "Curso adicionado aos favoritos."
        : "Curso removido dos favoritos.") +
        (stored ? "" : " Salvo apenas nesta sessão."),
    );
  }
});
async function share() {
  const url = location.origin + location.pathname;
  try {
    if (navigator.share) {
      await navigator.share({ title: main.querySelector("h1")?.textContent, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    notify("Link copiado.");
  } catch (error) {
    // Fechar a janela de compartilhamento não é falha.
    if (error?.name !== "AbortError") notify("Não foi possível compartilhar. Copie o endereço da página.");
  }
}

// O aviso fica na página até a pessoa sair: não some sozinho.
let cleared = [];
function offerUndo(slugs) {
  if (!slugs.length) return;
  cleared = slugs;
  const notice = document.createElement("div");
  notice.className = "wrap notice undo";
  notice.setAttribute("role", "status");
  notice.innerHTML = `<span>Favoritos apagados.</span> <button type="button" class="outline" data-undo-favorites>Desfazer</button>`;
  main.prepend(notice);
  notice.querySelector("button").focus();
}

async function undoClear() {
  const slugs = cleared;
  if (accountCsrf) {
    await saveAccountFavorites({ action: "import", slugs: slugs.slice(0, 100) });
    return;
  }
  saved = localFavorites = slugs;
  try {
    localStorage.setItem("cp-favoritos", JSON.stringify(slugs));
  } catch {
    notify("Favoritos restaurados apenas nesta sessão.");
  }
  updateFavoriteCount();
  await load();
  main.querySelector("h1")?.focus();
}

function updateFavoriteButton(button, on) {
  const title = button.closest("article")?.querySelector("h3")?.textContent
    || data.find((course) => course.slug === button.dataset.fav)?.title
    || main.querySelector("h1")?.textContent;
  button.setAttribute("aria-pressed", String(on));
  if (button.classList.contains("fav")) {
    button.setAttribute("aria-label", (on ? "Remover dos" : "Adicionar aos") + " favoritos: " + title);
  } else {
    button.innerHTML = icon("heart") + " " + (on ? "Remover dos favoritos" : "Salvar nos favoritos");
  }
}

function restoreFavorites() {
  for (const button of main.querySelectorAll("[data-fav]")) {
    const on = saved.includes(button.dataset.fav);
    if (button.getAttribute("aria-pressed") !== String(on)) updateFavoriteButton(button, on);
  }
}

function localFavoritesToCopy() {
  return [...new Set(localFavorites)].filter(
    slug => /^[a-z0-9-]{1,250}$/.test(slug) && !saved.includes(slug),
  );
}

function updateFavoriteCount() {
  const link = root.querySelector(".favlink");
  link.querySelector(".count").textContent = saved.length;
  link.setAttribute("aria-label", `Favoritos ${saved.length}`);
}

async function loadAccountFavorites() {
  try {
    const response = await fetch("/api/conta/favoritos/");
    if (response.status === 401) {
      accountPending = false;
    } else if (response.ok) {
      const result = await response.json();
      accountCsrf = result.csrf;
      saved = result.slugs;
      accountPending = false;
    }
  } catch {}
  updateFavoriteCount();
}

async function saveAccountFavorites(command) {
  if (saving) return;
  saving = true;
  try {
    const response = await fetch("/api/conta/favoritos/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csrf: accountCsrf, ...command }),
    });
    const result = await response.json();
    if (!response.ok) {
      notify(result.error || "Não foi possível atualizar os favoritos.");
      return;
    }
    saved = result.slugs;
    updateFavoriteCount();
    if (path === "favoritos") {
      await load();
      main.querySelector("h1[tabindex], .btn")?.focus();
    } else restoreFavorites();
    notify(command.action === "import" ? "Favoritos da conta atualizados."
      : command.action === "clear" ? "Favoritos apagados da conta."
      : command.saved ? "Curso adicionado aos favoritos." : "Curso removido dos favoritos.");
  } catch {
    notify("Não foi possível atualizar os favoritos.");
  } finally {
    saving = false;
  }
}

// O HTML do servidor chega antes dos handlers; controles marcados com
// data-js-only ficam desabilitados até aqui, em vez de ignorar o clique.
function markReady() {
  root.dataset.ready = "true";
  for (const el of root.querySelectorAll("[data-js-only]")) el.disabled = false;
}

async function load() {
  if (path === "favoritos" && !saved.length) {
    data = [];
    render();
    markReady();
    return;
  }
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
    data = envelope.items;
    const dynamicPage =
      path === "favoritos" || (path === "alertas" && !!location.search);
    render(
      dynamicPage ||
        !!main.querySelector("#retry") ||
        !main.querySelector("h1"),
    );
    restoreFavorites();
    markReady();
  } catch {
    main.innerHTML =
      '<div class="wrap page"><h1>Não foi possível carregar os cursos</h1><p>Confira sua conexão e tente novamente.</p><button class="btn" id="retry">Tentar novamente</button></div>';
    document.querySelector("#retry").onclick = load;
  }
}
if (accountPending) {
  saved = [];
  updateFavoriteCount();
  await loadAccountFavorites();
  if (!accountCsrf && !accountPending) saved = localFavorites;
  updateFavoriteCount();
  addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
}
// O catálogo já vem filtrado do servidor. Redesenhar depois apagaria o que a
// pessoa digitou ou marcou enquanto a página carregava.
if (
  ((!path || ["cursos", "instituicoes", "areas"].includes(path)) && main.querySelector("h1")) ||
  path === "privacidade" ||
  (catalogIndependentPages.includes(path) && main.querySelector("h1")) ||
  (path === "alertas" && !alertsEnabled)
) {
  render(false);
  restoreFavorites();
  markReady();
} else load();
