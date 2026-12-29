import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
async function visit(page, route) {
  await page.goto(route);
  if (new URL(page.url()).pathname === "/como-funciona/")
    await page.getByRole("heading", { level: 1, name: "Como funciona" }).waitFor();
  else await page.locator('#app[data-ready="true"]').waitFor();
}
const detail = "/cursos/introducao-a-programacao-com-python/";
const routes = [
  "/",
  "/cursos/",
  "/cursos/?mode=On-line",
  detail,
  "/favoritos/",
  "/design-system/",
  "/alertas/",
  "/como-funciona/",
  "/para-instituicoes/",
  "/privacidade/",
  "/termos/",
  "/acessibilidade/",
];
test("mantém o tema claro com preferência do sistema pelo escuro", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await visit(page, "/");
  const palette = () =>
    page.locator("html").evaluate((root) => {
      const style = getComputedStyle(root);
      return { background: style.backgroundColor, text: style.color };
    });
  const lightPalette = await palette();

  await page.emulateMedia({ colorScheme: "dark" });
  await visit(page, "/");
  await expect(page.locator("html")).toHaveCSS(
    "color-scheme",
    /^(?:light only|only light)$/,
  );
  expect(await palette()).toEqual(lightPalette);
});
test("identidade institucional e documentos públicos funcionam sem consultar o catálogo", async ({
  page,
}) => {
  await page.route("**/api/courses/**", (request) => request.abort());
  await visit(page, "/termos/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Termos de Uso",
  );
  await expect(page.locator("main")).toContainText(
    "Klivfy Tecnologia e Consultoria em TI LTDA",
  );
  await expect(page.locator("footer")).toContainText("68.027.889/0001-34");
  await expect(
    page.locator("footer").getByRole("link", { name: "Sobre a Klivfy" }),
  ).toHaveAttribute("href", "https://klivfy.com/pt-BR/institucional");
  await page
    .getByRole("link", { name: "Aviso de Privacidade do Curso Público" })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Privacidade",
  );
  await expect(page.locator("main")).toContainText(
    "um projeto da Klivfy Tecnologia",
  );
});
test("cada página pública tem título, descrição, prévia e ícone próprios", async ({ page, request }) => {
  const head = async (route) => {
    await visit(page, route);
    return page.evaluate(() => ({
      title: document.title,
      description: document.querySelector('meta[name="description"]').content,
      image: document.querySelector('meta[property="og:image"]').content,
      canonical: document.querySelector('link[rel="canonical"]').href,
    }));
  };
  const home = await head("/");
  const course = await head(detail);
  expect(home.title).toBe("Curso Público: cursos gratuitos de instituições públicas");
  expect(course.title).toBe("Introdução à programação com Python | Curso Público");
  expect(course.description).toContain("Curso gratuito on-line de");
  expect(course.description).not.toBe(home.description);
  expect(new URL(course.canonical).pathname).toBe(detail);
  for (const image of [home.image, course.image]) {
    const response = await request.get(new URL(image).pathname);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");
  }
  expect((await request.get("/og/curso-que-nao-existe/")).status()).toBe(404);
  expect((await request.get("/favicon.ico")).status()).toBe(200);

  await visit(page, detail);
  const data = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
  expect(data["@type"]).toBe("Course");
  expect(data.name).toBe("Introdução à programação com Python");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).toContain(detail);
});

test("compartilhar copia o link e apagar favoritos pode ser desfeito", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined }));
  await visit(page, detail);
  await page.getByRole("button", { name: "Compartilhar" }).click();
  await expect(page.locator("#toast")).toHaveText("Link copiado.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());

  await page.getByRole("button", { name: "Salvar nos favoritos" }).click();
  await visit(page, "/favoritos/");
  await page.getByRole("button", { name: "Apagar todos os favoritos" }).click();
  const undo = page.getByRole("button", { name: "Desfazer" });
  await expect(undo).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  await undo.press("Enter");
  await expect(page.locator(".course")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Favoritos 1", exact: true })).toBeVisible();
});

test("busca, filtros, favoritos e relato", async ({ page }) => {
  await visit(page, "/");
  await page.getByLabel("O que você quer aprender?").fill("python");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.locator(".course")).toHaveCount(1);
  await page.getByText("Ver detalhes", { exact: true }).click();
  await page.getByRole("button", { name: "Salvar nos favoritos" }).click();
  await expect(page.getByRole("link", { name: "Favoritos 1", exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Reportar informação incorreta" })
    .click();
  const reason = page.getByLabel("Motivo do relato");
  await page.getByRole("button", { name: "Enviar relato" }).click();
  await expect(reason).toBeFocused();
  await expect(page.locator(".formmsg:visible")).toContainText("Selecione o motivo");
  await reason.selectOption({ label: "Informações contraditórias" });
  await page
    .getByLabel("Qual informação precisa de correção?")
    .fill("Conferir carga horária.");
  await page.getByRole("button", { name: "Enviar relato" }).click();
  await expect(page.locator(".formmsg:visible")).toContainText(
    "Relato enviado",
  );
  await expect(page.getByLabel("Referência do relato")).toHaveValue(/^[a-z0-9]+$/);
  await expect(page.getByRole("button", { name: "Enviar relato" })).toBeHidden();
  await page.keyboard.press("Escape");
  await page.locator(".favlink").click();
  await expect(page.locator(".course")).toHaveCount(1);
  await page.reload();
  await page.getByRole("button", { name: "Apagar todos os favoritos" }).click();
  await expect(page.getByRole("link", { name: "Favoritos 0", exact: true })).toBeVisible();
  await expect(page.locator("h1")).toHaveText(
    "Você ainda não salvou nenhum curso.",
  );
  expect(await page.evaluate(() => localStorage.getItem("cp-favoritos"))).toBe(
    null,
  );
  await page.evaluate(() =>
    localStorage.setItem("cp-favoritos", JSON.stringify(["curso-arquivado"])),
  );
  await visit(page, "/favoritos/");
  await expect(
    page.getByText("Os cursos salvos estão indisponíveis."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Apagar todos os favoritos" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Você ainda não salvou nenhum curso.",
  );
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator("main .btn").click();
  await page.waitForURL(/\/cursos\/$/);
  await page.locator('#app[data-ready="true"]').waitFor();
  await page.getByRole("button", { name: /Filtros/ }).click();
  await expect(page.locator("#drawer")).toBeVisible();
  await page
    .locator("#drawer")
    .getByLabel(/On-line/)
    .check();
  await page.getByRole("button", { name: "Ver resultados" }).click();
  await page.getByLabel("Remover filtro On-line").click();
  const catalog = await (await page.request.get("/api/courses/")).json();
  await expect(page.locator(".results h2")).toHaveText(
    `${catalog.total} cursos`,
  );
});
test("alerta com validação, prévia e sucesso", async ({ page }) => {
  await visit(page, "/alertas/");
  await page.getByRole("button", { name: "Criar alerta" }).click();
  await expect(page.locator(".formmsg")).toContainText("Preencha");
  await page.getByLabel("Assunto de interesse").fill("tecnologia");
  await page.getByLabel("Modalidade").selectOption("On-line");
  await page.getByLabel("E-mail", { exact: true }).fill("teste@example.test");
  await page.getByLabel(/Concordo/).check();
  await expect(page.locator(".preview")).toContainText("tecnologia");
  await page.getByRole("button", { name: "Criar alerta" }).click();
  await expect(page.locator(".formmsg")).toContainText("Alerta criado");
});
test("menu por teclado e estados", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await visit(page, "/");
  await page.getByRole("button", { name: "Abrir menu" }).press("Enter");
  await page.locator("#menu").getByText("Como funciona").click();
  await expect(page.locator("h1")).toHaveText("Como funciona");
  await visit(page, "/design-system/");
  const field = page.getByLabel("Estado da interface");
  for (const value of await field.locator("option").allTextContents()) {
    await field.selectOption(value);
    await expect(page.locator("#scenario [role=status]")).not.toBeEmpty();
  }
});

test("Como funciona conserva o conteúdo, o menu e os favoritos sem carregar o catálogo", async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  const requests = [];
  page.on("request", (request) => requests.push(new URL(request.url()).pathname));
  await page.addInitScript(() => localStorage.setItem("cp-favoritos", '["primeiro","segundo"]'));
  await visit(page, "/como-funciona/");
  await expect(page).toHaveTitle("Como funciona | Curso Público");
  await expect(page.locator("main h2")).toHaveText([
    "Da busca à inscrição", "Quais cursos entram no catálogo?", "Ingresso e avaliação", "Gratuidade e verificação",
  ]);
  await expect(page.getByRole("link", { name: "Favoritos 2" })).toHaveAttribute("href", "/favoritos/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Pular para o conteúdo" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const trigger = page.getByRole("button", { name: "Abrir menu" });
  await trigger.press("Enter");
  await expect(page.getByRole("dialog", { name: "Menu principal" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Fechar menu" })).toBeFocused();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Como funciona" })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(requests.some((path) => path.startsWith("/api/courses") || path.startsWith("/js/"))).toBe(false);
  const audit = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(audit.violations.map(({ id }) => id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 760 } });
  try {
    const fallback = await context.newPage();
    const response = await fallback.goto("/como-funciona/");
    expect(response.status()).toBe(200);
    await expect(fallback).toHaveTitle("Como funciona | Curso Público");
    await expect(fallback.getByRole("heading", { name: "Seleção por sorteio" })).toBeVisible();
    await expect(fallback.getByRole("link", { name: "Sobre a Klivfy" })).toHaveAttribute("href", "https://klivfy.com/pt-BR/institucional");
    await fallback.getByRole("link", { name: "Encontrar cursos", exact: true }).first().click();
    await expect(fallback).toHaveURL(/\/cursos\/$/);
  } finally {
    await context.close();
  }
});
for (const [width, height] of [
  [320, 700],
  [375, 812],
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1440, 900],
])
  test("layout " + width, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const [i, route] of routes.entries()) {
      await visit(page, route);
      await page.locator("h1").waitFor();
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      expect(overflow, route + " a " + width + " px").toBe(false);
      if ([375, 768, 1440].includes(width) && i < 6) {
        if (i === 4) {
          await visit(page, detail);
          await page
            .getByRole("button", { name: "Salvar nos favoritos" })
            .click();
          await visit(page, route);
          await page.locator(".course").waitFor();
        }
        mkdirSync("screenshots/mvp", { recursive: true });
        await page.screenshot({
          path:
            "screenshots/mvp/" +
            [
              "inicio",
              "catalogo",
              "filtros",
              "detalhes",
              "favoritos",
              "design-system",
            ][i] +
            "-" +
            width +
            ".png",
          fullPage: true,
        });
      }
    }
  });
test("axe nas rotas", async ({ page }) => {
  for (const route of routes) {
    await visit(page, route);
    await page.locator("h1").waitFor();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      route,
    ).toEqual([]);
  }
});
test("contraste forçado, movimento reduzido e teclado", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 730 });
  await visit(page, "/cursos/");
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  const button = page.getByRole("button", { name: /Filtros/ });
  await button.press("Enter");
  await expect(page.locator("#drawer [data-close]")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
});
test("botão Filtros fica desabilitado até a página hidratar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const slow = async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  };
  await page.route("**/js/main.js", slow);
  await page.route("**/api/courses/**", slow);
  await page.goto("/cursos/", { waitUntil: "commit" });
  const button = page.getByRole("button", { name: /Filtros/ });
  const heart = page.locator(".course .fav").first();
  await expect(button).toBeDisabled();
  await expect(heart).toBeDisabled();
  await expect(page.locator('#app[data-ready="true"]')).toBeAttached({
    timeout: 15000,
  });
  await expect(button).toBeEnabled();
  await expect(heart).toBeEnabled();
  await button.click();
  await expect(page.locator("#drawer")).toBeVisible();
});
test("filtros ficam na página quando o JavaScript está desligado", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 375, height: 812 },
  });
  const page = await context.newPage();
  try {
    await page.goto("/cursos/");
    await expect(page.locator(".catalog aside .filterform")).toBeVisible();
    await expect(page.locator(".mobilefilters")).toBeHidden();
    await expect(page.locator(".course .fav").first()).toBeDisabled();
  } finally {
    await context.close();
  }
});
test("botão Ver todos os cursos tem alvo de toque de 44 px no celular", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await visit(page, "/");
  const box = await page
    .getByRole("link", { name: "Ver todos os cursos" })
    .boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
});
test("cabeçalho tem uma só ação para o catálogo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await visit(page, "/cursos/");
  const link = page
    .locator("header")
    .getByRole("link", { name: "Encontrar cursos" });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute("aria-current", "page");
});
test("erro de carregamento e nova tentativa", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("cp-favoritos", '["introducao-a-programacao-com-python"]'),
  );
  await page.route("**/api/courses/**", (r) =>
    r.fulfill({ status: 503, body: "Indisponível" }),
  );
  await page.goto("/favoritos/");
  await expect(page.locator("h1")).toHaveText(
    "Não foi possível carregar os cursos",
  );
  await page.unroute("**/api/courses/**");
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.locator(".course")).toHaveCount(1);
});
test("catálogo filtrado não é redesenhado nem depende da API", async ({ page }) => {
  const requests = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/courses/"))
      requests.push(request.url());
  });
  await visit(page, "/cursos/?mode=On-line&utm_source=whatsapp");
  await expect(page.locator(".course").first()).toBeVisible();
  await expect(page.locator(".activechips .chip")).toHaveCount(1);
  expect(requests).toEqual([]);
});
test("ficha leva às páginas da instituição e da área", async ({ page }) => {
  await visit(page, detail);
  await page.locator(".detail .lead a").click();
  await page.locator('#app[data-ready="true"]').waitFor();
  await expect(page).toHaveURL(/\/instituicoes\/[a-z0-9-]+\/$/);
  await expect(page.locator(".course").first()).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  const institution = new URL(page.url()).pathname;
  const sitemap = await (await page.request.get("/sitemap.xml")).text();
  expect(sitemap).toContain(institution);

  await visit(page, detail);
  await page.locator(".detail h1 ~ p a[href^='/areas/']").click();
  await page.locator('#app[data-ready="true"]').waitFor();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Cursos na área de /);
  await page.setViewportSize({ width: 320, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await page.request.get("/areas/area-que-nao-existe/")).status()).toBe(404);
  expect((await page.request.get("/instituicoes/")).status()).toBe(404);
});
test("curso por sorteio e busca sem resultado", async ({ page }) => {
  await visit(page, "/cursos/fundamentos-da-gestao-publica/");
  await expect(page.locator(".tint")).toContainText("Seleção por sorteio");
  await expect(page.locator(".tint")).not.toContainText("Sem seleção");
  await visit(page, "/cursos/?q=xyz-inexistente");
  await expect(
    page.getByRole("heading", { name: "Nenhum curso encontrado" }),
  ).toBeVisible();
});
test("refluxo com ampliação de 200%", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const route of [
    "/",
    "/cursos/",
    detail,
    "/alertas/",
    "/design-system/",
  ]) {
    await visit(page, route);
    await page.evaluate(() => {
      document.documentElement.style.zoom = "2";
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      route,
    ).toBe(true);
  }
});

test.describe("Controles em tela de toque", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 730 } });

  test("busca, favoritos e navegação móvel", async ({ page }) => {
    await visit(page, "/cursos/");
    const search = page.getByRole("textbox", { name: "Buscar no catálogo" });
    expect(await search.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
    const menu = page.getByRole("button", { name: "Abrir menu" });
    for (const control of [menu, page.locator(".favlink"), page.locator(".fav").first()]) {
      const box = await control.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
    await menu.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Menu principal" });
    await expect(dialog.getByRole("button", { name: "Fechar menu" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("link").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
  });
});

test("início e detalhes usam o catálogo renderizado no servidor", async ({ page }) => {
  const requests = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname.startsWith("/api/courses/"))
      requests.push(request.url());
  });
  await visit(page, "/");
  await expect(page.locator(".course").first()).toBeVisible();
  await visit(page, detail);
  await page.getByRole("button", { name: "Salvar nos favoritos" }).click();
  await page.reload();
  await expect(page.locator(".enroll [data-fav]")).toHaveAttribute("aria-pressed", "true");
  expect(requests).toEqual([]);
});
