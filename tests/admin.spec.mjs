import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { demoConsentVersion } from "../public/js/privacy.js";
import { mkdirSync } from "node:fs";
test.setTimeout(30000);
async function login(page, email = process.env.E2E_EMAIL) {
  await page.goto("/admin/login/");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(process.env.E2E_PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(
    page.getByRole("heading", { name: "Painel editorial" }),
  ).toBeVisible();
}
test("autorização HTTP, sessão e proteção de formulários", async ({
  page,
  request,
}) => {
  await page.goto("/admin/cursos/");
  await expect(page).toHaveURL(/admin\/login/);
  const denied = await request.post("/api/admin/course/", {
    headers: { origin: process.env.BASE_URL || "http://127.0.0.1:3000" },
    data: {},
  });
  expect(denied.status()).toBe(401);
  await login(page);
  const invalid = await page.request.post("/api/admin/course/", {
    headers: { origin: process.env.BASE_URL || "http://127.0.0.1:3000" },
    data: {
      csrf: "bad",
      courseId: "unknown",
      action: "edit",
      reason: "teste",
      version: 1,
    },
  });
  expect(invalid.status()).toBe(403);
  const cookies = await page.context().cookies();
  const session = cookies.find((c) => c.name === "cp_session");
  expect(session.httpOnly).toBe(true);
  expect(session.sameSite).toBe("Strict");
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page).toHaveURL(/admin\/login/);
});
test("painel mostra papel em português, página atual e indicadores navegáveis", async ({
  page,
}) => {
  await login(page);
  const main = page.locator("main");
  await expect(main.locator("p").first()).toHaveText(/ · Administrador$/);
  await expect(main).not.toContainText(
    /SUCCEEDED|PARTIALLY_SUCCEEDED|RUNNING|\d{4}-\d{2}-\d{2}T/,
  );
  const nav = page.getByRole("navigation", { name: "Administração" });
  await expect(nav.getByRole("link", { name: "Painel" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.getByRole("link", { name: /^Em revisão: \d+$/ }).click();
  await expect(page).toHaveURL(/\/admin\/cursos\/\?status=IN_REVIEW$/);
  await expect(nav.getByRole("link", { name: "Cursos" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Painel" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
});
test("administrador atende pedido de exclusão de alerta pelo painel", async ({
  page,
  request,
}) => {
  const email = "exclusao-" + randomUUID() + "@example.test";
  const headers = { origin: process.env.BASE_URL || "http://127.0.0.1:3000" };
  const created = await request.post("/api/alerts/", {
    headers,
    data: {
      email,
      consent: true,
      consentVersion: demoConsentVersion,
      frequency: "WEEKLY",
      filters: { theme: "tecnologia", mode: "On-line", state: "SP" },
    },
  });
  expect(created.status()).toBe(202);
  await login(page);
  await page.getByRole("link", { name: "Gerenciar privacidade" }).click();
  const address = page.getByLabel("E-mail do pedido");
  const search = page.getByRole("button", { name: "Localizar alerta" });
  await address.fill(email);
  await search.click();
  await expect(
    page.getByRole("status").filter({ hasText: "Alerta localizado" }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Alterar endereço" }).click();
  await expect(address).toBeEditable();
  await search.click();
  await page
    .getByRole("checkbox", { name: /Verifiquei a titularidade/ })
    .check();
  await page.getByRole("button", { name: "Excluir alerta" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Alerta excluído do banco ativo" }),
  ).toBeVisible();
  await address.fill(email);
  await search.click();
  await expect(
    page.getByRole("status").filter({ hasText: "Nenhum alerta" }),
  ).toBeVisible();
});

test("sessão anônima e editor não acessam dados de privacidade", async ({
  page,
  request,
}) => {
  const headers = { origin: process.env.BASE_URL || "http://127.0.0.1:3000" };
  const path = "/api/admin/alert/privacy/";
  const data = {
    action: "lookup",
    email: "exclusao@example.test",
    csrf: "invalid",
  };
  expect((await request.post(path, { headers, data })).status()).toBe(401);
  await login(page, process.env.E2E_EDITOR_EMAIL);
  const csrf = await page.locator('input[name="csrf"]').first().inputValue();
  expect(
    (
      await page.request.post(path, { headers, data: { ...data, csrf } })
    ).status(),
  ).toBe(403);
  await page.goto("/admin/privacidade/");
  await expect(
    page.getByText("Área restrita a administradores."),
  ).toBeVisible();
  await expect(page.getByLabel("E-mail do pedido")).toHaveCount(0);
});

test("editor revisa, aprova, publica e consulta histórico", async ({
  page,
}) => {
  await login(page, process.env.E2E_EDITOR_EMAIL);
  await page.goto("/admin/cursos/?q=Python&status=PUBLISHED");
  await page
    .getByRole("link", {
      name: "Introdução à programação com Python",
      exact: true,
    })
    .click();
  const edit = page;
  await edit
    .getByRole("textbox", { name: "Resumo", exact: true })
    .fill("Resumo revisado no fluxo automatizado de homologação.");
  await edit
    .getByLabel("Justificativa", { exact: true })
    .fill("Teste da revisão editorial");
  await edit.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.locator("h1")).toHaveText(
    "Introdução à programação com Python",
  );
  await expect(page.getByText(/IN_REVIEW · versão/)).toBeVisible();
  for (const action of ["approve", "publish"]) {
    const form = page;
    await form
      .getByRole("combobox", { name: "Ação", exact: true })
      .selectOption(action);
    await form
      .getByLabel("Justificativa da decisão")
      .fill("Conferido para demonstração");
    await form.getByLabel(/Conferi as informações/).check();
    await form.getByRole("button", { name: "Registrar decisão" }).click();
    await expect(
      page.getByText(
        new RegExp(
          (action === "approve" ? "APPROVED" : "PUBLISHED") + " · versão",
        ),
      ),
    ).toBeVisible();
  }
  await expect(
    page.getByRole("heading", { name: "Histórico", exact: true }),
  ).toBeVisible();
  const response = await page.request.get(
    "/api/courses/introducao-a-programacao-com-python/",
  );
  expect(response.ok()).toBe(true);
  expect((await response.json()).items[0].summary).toContain("Resumo revisado");
});
test("painel executa fixture autorizada e mostra ImportRun", async ({
  page,
}) => {
  await login(page);
  await page.goto("/admin/fontes/");
  const section = page
    .locator("section")
    .filter({ hasText: "fixture-ifrs" })
    .first();
  await section
    .getByRole("combobox", { name: "Modo", exact: true })
    .selectOption("false");
  await section.getByLabel("Confirmo a execução para esta fonte.").check();
  await Promise.all([
    page.waitForEvent("load"),
    section.getByRole("button", { name: "Executar coleta" }).click(),
  ]);
  await expect(
    section.locator("summary").filter({ hasText: "SUCCEEDED" }).first(),
  ).toBeVisible();
  await section
    .locator("summary")
    .filter({ hasText: "SUCCEEDED" })
    .first()
    .click();
  await expect(
    section.getByText(/encontrados;.*rejeitados;/).first(),
  ).toBeVisible();
});
test("cadastro manual preserva evidência e mantém o curso em revisão", async ({
  page,
  request,
}) => {
  const path = "/api/admin/course/create/";
  const origin = process.env.BASE_URL || "http://127.0.0.1:3000";
  expect(
    (await request.post(path, { headers: { origin }, data: {} })).status(),
  ).toBe(401);
  await login(page, process.env.E2E_EDITOR_EMAIL);
  await page.goto("/admin/cursos/");
  await page.getByText("Cadastrar rascunho", { exact: true }).click();
  const form = page
    .locator("form")
    .filter({ has: page.getByLabel("Fonte oficial") });
  const fields = {
    externalId: "ensaio-manual",
    title: "Oferta sintética de cadastro manual",
    knowledgeArea: "Comunicação",
    officialUrl: "https://cursosmooc.cps.sp.gov.br/",
    observation: "Observação usada no teste de registro manual.",
  };
  for (const [name, value] of Object.entries(fields))
    await form.locator(`[name="${name}"]`).fill(value);
  const csrf = await form.locator('[name="csrf"]').getAttribute("value");
  const sourceId = await form.locator('[name="sourceId"]').inputValue();
  const create = (patch) =>
    page.request.post(path, {
      headers: { origin },
      data: { ...fields, csrf, sourceId, ...patch },
    });
  expect((await create({ csrf: "inválido" })).status()).toBe(403);
  expect(
    (await create({ officialUrl: "https://example.test/" })).status(),
  ).toBe(422);
  await form.getByRole("button", { name: "Criar rascunho" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    fields.title,
  );
  await expect(page.getByText(/IN_REVIEW · versão 1/)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Conferência para publicação" }),
  ).toContainText("Gratuidade não confirmada");
  await page.getByText(/^Coletado em /).click();
  await expect(
    page.getByText(fields.observation, { exact: false }),
  ).toBeVisible();
  await page.getByText(/^CREATED · /).click();
  await expect(
    page.getByText("Registro manual enviado para revisão."),
  ).toBeVisible();
  expect(
    (await request.get("/api/courses/cps-mooc-ensaio-manual/")).status(),
  ).toBe(404);
  expect((await create({})).status()).toBe(409);
});
test("acessibilidade e layout administrativo", async ({ page }) => {
  await login(page);
  for (const route of [
    "/admin/",
    "/admin/cursos/",
    "/admin/fontes/",
    "/admin/relatos/",
    "/admin/duplicatas/",
    "/admin/usuarios/",
  ]) {
    await page.goto(route);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.setViewportSize({ width: 320, height: 812 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      route,
    ).toBe(true);
    mkdirSync("screenshots/mvp", { recursive: true });
    await page.screenshot({
      path:
        "screenshots/mvp/admin-" +
        (route.split("/")[2] || "painel") +
        "-320.png",
      fullPage: true,
    });
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      results.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary,
        })),
      })),
      route,
    ).toEqual([]);
  }
});

test("rascunho incompleto acessível, bloqueio, publicação e arquivamento", async ({
  page,
}) => {
  await login(page, process.env.E2E_EDITOR_EMAIL);
  await page.goto("/admin/cursos/?q=revisão+progressiva");
  await page
    .getByRole("link", { name: "Oferta de teste para revisão progressiva" })
    .click();
  const check = page.getByRole("region", {
    name: "Conferência para publicação",
  });
  await expect(check.getByText("Gratuidade não confirmada")).toBeVisible();
  await expect(
    check.getByText("Evidência e verificação obrigatórias"),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Modalidade", exact: true }),
  ).toHaveValue("");
  await page
    .getByRole("textbox", { name: "Resumo", exact: true })
    .fill("Revisão parcial de uma oferta fictícia.");
  await page
    .getByLabel("Justificativa", { exact: true })
    .fill("Salvar sem inventar dados que ainda não foram verificados");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByText(/IN_REVIEW · versão 2/)).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Modalidade", exact: true }),
  ).toHaveValue("");
  await expect(page.getByLabel("URL oficial")).toHaveValue("");

  const decision = async (action) => {
    await page
      .getByRole("combobox", { name: "Ação", exact: true })
      .selectOption(action);
    await page
      .getByLabel("Justificativa da decisão")
      .fill("Decisão no ensaio sintético");
    await page.getByLabel(/Conferi as informações/).check();
    await page.getByRole("button", { name: "Registrar decisão" }).click();
  };
  await decision("approve");
  await expect(
    page.getByRole("status").filter({ hasText: "Gratuidade não confirmada" }),
  ).toContainText("Evidência e verificação obrigatórias");
  await expect(check.getByRole("heading")).toHaveText(
    "Conferência para publicação",
  );

  await page
    .getByLabel("URL oficial")
    .fill("https://example.test/oferta-sintetica");
  await page
    .getByRole("combobox", { name: "Gratuidade", exact: true })
    .selectOption("true");
  await page
    .getByRole("combobox", { name: "Modalidade", exact: true })
    .selectOption("ONLINE");
  await page
    .getByRole("combobox", { name: "Forma de ingresso", exact: true })
    .selectOption("NONE");
  await page
    .getByRole("combobox", { name: "Avaliação para ingresso", exact: true })
    .selectOption("false");
  await page
    .getByRole("combobox", { name: "Situação da inscrição", exact: true })
    .selectOption("CONTINUOUS");
  await page
    .getByRole("combobox", { name: "Fluxo contínuo", exact: true })
    .selectOption("true");
  await page
    .getByLabel("Evidência do ingresso")
    .fill("Exemplo de inscrição direta, fictício e usado apenas no teste.");
  await page.getByLabel("Verificado em (UTC)").fill("2026-11-27T11:00");
  await page
    .getByLabel("Justificativa", { exact: true })
    .fill("Completar os critérios sintéticos");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(
    check.getByText(/Campos obrigatórios preenchidos/),
  ).toBeVisible();

  const path = "/api/courses/oferta-e2e-revisao-progressiva/";
  await decision("approve");
  await expect(page.getByText(/APPROVED · versão/)).toBeVisible();
  expect((await page.request.get(path)).status()).toBe(404);
  await decision("publish");
  await expect(page.getByText(/PUBLISHED · versão/)).toBeVisible();
  expect((await page.request.get(path)).status()).toBe(200);
  await decision("archive");
  await expect(page.getByText(/ARCHIVED · versão/)).toBeVisible();
  expect((await page.request.get(path)).status()).toBe(404);
});
