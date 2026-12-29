import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { demoConsentVersion } from "../public/js/privacy.js";
import { mkdirSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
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
test("localiza um relato, registra a decisão e remove texto com histórico", async ({ page }) => {
  test.setTimeout(90000);
  await page.goto("/cursos/introducao-a-programacao-com-python/");
  await page.getByRole("button", { name: "Reportar informação incorreta" }).click();
  await page.getByLabel("Motivo do relato").selectOption("CONTRADICTION");
  const observation = "Relato para conferir no painel " + randomUUID();
  await page.getByLabel(/Qual informação precisa de correção/).fill(observation);
  await page.getByRole("button", { name: "Enviar relato" }).click();
  const receipt = page.getByLabel("Referência do relato");
  await expect(receipt).toHaveValue(/^[a-z0-9]+$/);
  const reference = await receipt.inputValue();
  await login(page);
  await page.goto("/admin/relatos/");
  await page.getByLabel("Referência do relato").fill(reference);
  await page.locator('select[name="categoria"]').selectOption("CONTRADICTION");
  await page.getByRole("button", { name: "Buscar relatos" }).click();
  await expect(page.getByText("1 relato encontrado", { exact: true })).toBeVisible();
  await page.getByRole("article").filter({ hasText: reference }).getByRole("link").click();
  await expect(page.getByRole("heading", { name: "Informações contraditórias" })).toBeVisible();
  await expect(page.getByText(observation)).toBeVisible();
  await expect(page.getByRole("link", { name: "Consultar evidência" })).toBeVisible();
  const treatment = page.locator("form").filter({ has: page.getByRole("button", { name: "Registrar decisão" }) });
  await treatment.locator('select[name="status"]').selectOption("DISMISSED");
  await treatment.getByLabel("Justificativa da decisão").fill("Dados conferidos com a página oficial.");
  await page.getByRole("button", { name: "Registrar decisão" }).click();
  await expect(page.getByText(/Novo → Improcedente/)).toBeVisible();
  await expect(page.getByText("Dados conferidos com a página oficial.")).toBeVisible();

  await page.goto("/admin/privacidade/");
  await expect(page.getByRole("link", { name: /Revisar texto de relatos encerrados/ })).toBeVisible();
  await page.getByRole("link", { name: /Revisar texto de relatos encerrados/ }).click();
  await expect(page.getByLabel(/Somente relatos com texto/)).toBeChecked();
  await expect(page.getByText(reference, { exact: false })).toHaveCount(0);

  await page.goto("/admin/privacidade/");
  await page.getByLabel("Referência do relato").fill(reference);
  await page.getByRole("button", { name: "Localizar relato" }).click();
  await expect(page.getByText("1 relato encontrado", { exact: true })).toBeVisible();
  await page.getByRole("article").filter({ hasText: reference }).getByRole("link").click();
  await page.getByText("Remover texto por privacidade", { exact: true }).click();
  await page.getByLabel("Confirmo a remoção da mensagem e da resolução.").check();
  await page.getByRole("button", { name: "Remover texto", exact: true }).click();
  await expect(page.getByText("Texto removido por privacidade.", { exact: true })).toBeVisible();
  await expect(page.getByText(observation)).toHaveCount(0);
  await expect(page.getByText("Dados conferidos com a página oficial.")).toHaveCount(0);
  await expect(page.getByRole("listitem").filter({ hasText: "Texto removido por privacidade" })).toBeVisible();
});
test("recuperação administrativa por link e troca autenticada no painel", async ({ page, browser, baseURL }) => {
  const email = randomUUID() + "@example.test";
  const original = randomUUID();
  const recovered = randomUUID();
  const changed = randomUUID();
  await login(page);
  await page.goto("/admin/usuarios/novo/");
  await page.getByLabel("Nome").fill("Operador de recuperação");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha inicial").fill(original);
  await page.getByRole("button", { name: "Criar acesso" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Usuário administrativo criado" })).toBeVisible();

  const other = await browser.newContext({ baseURL });
  const owner = await other.newPage();
  async function enter(password) {
    await owner.goto("/admin/login/");
    await owner.getByLabel("E-mail").fill(email);
    await owner.getByLabel("Senha", { exact: true }).fill(password);
    await owner.getByRole("button", { name: "Entrar" }).click();
    await expect(owner).toHaveURL(/\/admin\/$/);
  }
  try {
    await owner.goto("/admin/login/");
    await owner.getByRole("link", { name: "Esqueci minha senha" }).click();
    await owner.getByLabel("E-mail administrativo").fill(email);
    await owner.getByRole("button", { name: "Solicitar link" }).click();
    await expect(owner.getByRole("status")).toContainText("enviaremos");
    const dir = process.env.LOCAL_MAIL_DIR || ".local-mail";
    let resetUrl;
    for (const entry of await readdir(dir)) {
      const mail = JSON.parse(await readFile(join(dir, entry), "utf8"));
      if (mail.to === email && mail.subject.startsWith("Redefina sua senha administrativa")) {
        resetUrl = mail.text.split(" ").at(-1);
        break;
      }
    }
    expect(resetUrl).toBeDefined();
    const resetPage = await owner.goto(resetUrl);
    expect(resetPage.headers()["referrer-policy"]).toBe("no-referrer");
    await owner.getByLabel("Nova senha").fill(recovered);
    await owner.getByRole("button", { name: "Salvar nova senha" }).click();
    await expect(owner.getByText("Senha atualizada. Entre com a nova senha.")).toBeVisible();
    await enter(recovered);
    await expect(owner.getByRole("navigation", { name: "Administração" })
      .getByRole("link", { name: /Lotes|Auditoria|Privacidade|Usuários/ })).toHaveCount(0);
    await owner.getByRole("link", { name: "Segurança", exact: true }).click();
    await owner.getByLabel("Senha atual").fill(recovered);
    await owner.getByLabel("Nova senha").fill(changed);
    await owner.getByRole("button", { name: "Salvar nova senha" }).click();
    await expect(owner).toHaveURL(/\/admin\/login\/\?senha=atualizada$/);
    await enter(changed);
  } finally {
    await other.close();
  }
});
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
  await expect(page.getByText(/Em revisão · versão/)).toBeVisible();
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
          (action === "approve" ? "Aprovado" : "Publicado") + " · versão",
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
    section.locator("summary").filter({ hasText: "Concluída" }).first(),
  ).toBeVisible();
  await section
    .locator("summary")
    .filter({ hasText: "Concluída" })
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
  await expect(page.getByText(/Em revisão · versão 1/)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Conferência para publicação" }),
  ).toContainText("Gratuidade não confirmada");
  await page.getByText(/^Coletado em /).click();
  await expect(
    page.getByText(fields.observation, { exact: false }),
  ).toBeVisible();
  await page.getByText(/^Rascunho cadastrado · /).click();
  await expect(
    page.getByText("Registro manual enviado para revisão."),
  ).toBeVisible();
  expect(
    (await request.get("/api/courses/cps-mooc-ensaio-manual/")).status(),
  ).toBe(404);
  expect((await create({})).status()).toBe(409);
});
test("revisão em sequência e menu do painel no celular", async ({ page }) => {
  await login(page, process.env.E2E_EDITOR_EMAIL);
  await page.goto("/admin/cursos/");
  await page.getByText("Cadastrar rascunho", { exact: true }).click();
  const form = page.locator("form").filter({ has: page.getByLabel("Fonte oficial") });
  const csrf = await form.locator('[name="csrf"]').getAttribute("value");
  const sourceId = await form.locator('[name="sourceId"]').inputValue();
  const origin = process.env.BASE_URL || "http://127.0.0.1:3000";
  const ids = [];
  for (const externalId of ["sequencia-um", "sequencia-dois"]) {
    const response = await page.request.post("/api/admin/course/create/", {
      headers: { origin },
      data: {
        csrf, sourceId, externalId, title: "Rascunho da " + externalId, knowledgeArea: "Comunicação",
        officialUrl: "https://cursosmooc.cps.sp.gov.br/", observation: "Rascunho sintético da revisão em sequência.",
      },
    });
    ids.push((await response.json()).id);
  }

  await page.goto(`/admin/cursos/${ids[0]}/`);
  await page.getByLabel("Justificativa", { exact: true }).fill("Revisão em sequência");
  await page.getByRole("button", { name: "Salvar e abrir o próximo" }).click();
  await expect(page).toHaveURL(new RegExp("anterior=" + ids[0]));
  expect(page.url()).not.toContain(`/admin/cursos/${ids[0]}/`);
  await expect(page.getByRole("status").filter({ hasText: "Alteração registrada no curso anterior" })).toBeVisible();
  await page.getByRole("link", { name: "Voltar a ele" }).click();
  await expect(page.getByText(/Em revisão · versão 2/)).toBeVisible();

  await page.setViewportSize({ width: 320, height: 760 });
  const nav = page.getByRole("navigation", { name: "Administração" });
  await expect(nav).toBeHidden();
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.click();
  await expect(nav.getByRole("link", { name: "Duplicatas" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sair", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(nav).toBeHidden();
  await expect(menu).toBeFocused();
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
    "/admin/auditoria/",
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
    check.getByText("Informe o trecho de evidência da oferta"),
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
  await expect(page.getByText(/Em revisão · versão 2/)).toBeVisible();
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
  ).toContainText("Informe uma data de verificação válida e não futura");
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
    .getByLabel("Evidência da oferta")
    .fill("Exemplo de inscrição direta, fictício e usado apenas no teste.");
  await page.getByLabel("Verificado em (horário de Brasília)").fill("2026-11-27T11:00");
  await page.getByRole("combobox", { name: "Certificado", exact: true }).selectOption("true");
  await page.getByLabel("Emissão do certificado").selectOption("true");
  await page
    .getByLabel("Justificativa", { exact: true })
    .fill("Completar os critérios sintéticos");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(
    check.getByText(/Campos obrigatórios preenchidos/),
  ).toBeVisible();
  // O horário digitado em Brasília volta igual depois de salvo.
  await expect(page.getByLabel("Verificado em (horário de Brasília)")).toHaveValue("2026-11-27T11:00");

  const path = "/api/courses/oferta-e2e-revisao-progressiva/";
  await decision("approve");
  await expect(page.getByText(/Aprovado · versão/)).toBeVisible();
  expect((await page.request.get(path)).status()).toBe(404);
  await decision("publish");
  await expect(page.getByText(/Publicado · versão/)).toBeVisible();
  expect((await page.request.get(path)).status()).toBe(200);
  await decision("archive");
  await expect(page.getByText(/Arquivado · versão/)).toBeVisible();
  expect((await page.request.get(path)).status()).toBe(404);
});

test("painel por instituição e fonte reconcilia indicadores, bloqueios, comparação e auditoria", async ({ page, browser, baseURL, request }) => {
  test.setTimeout(65000);
  await page.setViewportSize({ width: 320, height: 760 });
  const exportPath = "/api/admin/auditoria/exportar/";
  expect((await request.get(exportPath)).status()).toBe(401);
  await login(page);
  await page.locator('select[name="instituicao"]').selectOption({ label: "Instituição de teste do painel" });
  await page.locator('select[name="fonte"]').selectOption({ label: "Fonte de teste do painel" });
  await page.getByRole("button", { name: "Filtrar indicadores" }).press("Enter");
  await expect(page).toHaveURL(/instituicao=.*fonte=/);
  const scopedDashboard = page.url();
  let reference;
  for (const [indicator, label, count] of [
    ["Publicados", "curso encontrado", 1],
    ["Em revisão", "cursos encontrados", 35],
    ["Desatualizados", "cursos encontrados", 0],
    ["Cursos com bloqueios", "cursos encontrados", 34],
    ["Fontes com falha", "fonte encontrada", 1],
    ["Relatos novos", "relato encontrado", 1],
    ["Possíveis duplicatas", "sugestão encontrada", 1],
  ]) {
    await page.getByRole("link", { name: indicator + ": " + count, exact: true }).press("Enter");
    await expect(page.getByText(count + " " + label, { exact: true })).toBeVisible();
    if (indicator === "Publicados") {
      const course = page.getByRole("link", { name: "Publicação do painel", exact: true });
      reference = (await course.getAttribute("href")).split("/")[3];
      await course.click();
      const comparison = page.getByRole("region", { name: "Comparação com a publicação" });
      await expect(comparison.getByText("Resumo publicado do teste.")).toBeVisible();
      await expect(comparison.getByText("Resumo em revisão do teste.")).toBeVisible();
    }
    if (indicator === "Cursos com bloqueios") {
      await page.locator('select[name="bloqueio"]').selectOption("certificado");
      await page.getByRole("button", { name: "Buscar", exact: true }).press("Enter");
      await expect(page.getByText("34 cursos encontrados", { exact: true })).toBeVisible();
      await page.getByRole("link", { name: "Próxima página" }).press("Enter");
      await expect(page.getByText("Página 2 de 2")).toBeVisible();
      await expect(page.getByText("34 cursos encontrados", { exact: true })).toBeVisible();
      await expect(page.locator(".admin-table tbody tr")).toHaveCount(4);
    }
    await page.goto(scopedDashboard);
  }

  // A 320 px os links do painel ficam atrás do botão "Menu".
  await page.getByRole("button", { name: "Menu" }).press("Enter");
  await page.getByRole("link", { name: "Auditoria", exact: true }).press("Enter");
  await page.locator('select[name="acao"]').selectOption("edit");
  await page.locator('select[name="entidade"]').selectOption("Course");
  await page.getByLabel("Referência técnica").fill(reference);
  await page.getByRole("button", { name: "Buscar eventos" }).press("Enter");
  await expect(page.getByText("33 eventos encontrados", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Próxima página" }).press("Enter");
  await expect(page.locator(".audit-results tbody tr")).toHaveCount(3);
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator("main")).not.toContainText("metadado privado de teste");
  const exportLink = await page.getByRole("link", { name: "Baixar CSV da auditoria" }).getAttribute("href");
  const file = await page.request.get(exportLink);
  expect(file.status()).toBe(200);
  expect(file.headers()["cache-control"]).toContain("no-store");
  const body = await file.text();
  expect(body.trim().split("\r\n")).toHaveLength(34);
  expect(body).toContain("Rascunho editado");
  expect(body).not.toContain(reference);
  expect(body).not.toMatch(/privado@example.test|metadado privado de teste/);

  const editor = await browser.newContext({ baseURL });
  try {
    const other = await editor.newPage();
    await login(other, process.env.E2E_EDITOR_EMAIL);
    const nav = other.getByRole("navigation", { name: "Administração" });
    await expect(nav.getByRole("link", { name: "Lotes" })).toBeVisible();
    await expect(nav.getByRole("link", { name: /Auditoria|Privacidade|Usuários/ })).toHaveCount(0);
    await other.goto("/admin/auditoria/");
    await expect(other.getByText("A auditoria é restrita à administração.")).toBeVisible();
    expect((await other.request.get(exportLink)).status()).toBe(403);
  } finally {
    await editor.close();
  }
});
