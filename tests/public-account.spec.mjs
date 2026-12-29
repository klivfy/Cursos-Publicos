import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

async function findMessage(email, subject) {
  const dir = process.env.LOCAL_MAIL_DIR || ".local-mail";
  for (const entry of await readdir(dir)) {
    const mail = JSON.parse(await readFile(join(dir, entry), "utf8"));
    if (mail.to === email && mail.subject === subject)
      return mail;
  }
  throw Error("A mensagem de teste esperada não chegou à caixa local.");
}

async function messageLink(email, subject) {
  return new URL((await findMessage(email, subject)).text.split(" ").at(-1));
}

async function checkPage(page, title) {
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  // Links e botões trocam de cor em 0,15 s; o contraste vale para a cor final.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id),
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

async function enter(page, email, password) {
  await page.goto("/conta/login/");
  const form = page
    .locator("form")
    .filter({ has: page.getByLabel("Senha", { exact: true }) });
  await form.getByLabel("E-mail").fill(email);
  await form.getByLabel("Senha", { exact: true }).fill(password);
  await form.getByRole("button", { name: "Entrar" }).press("Enter");
  await expect(page).toHaveURL(/\/conta\/$/);
}

test("conta pública confirma e-mail, sincroniza favoritos, recupera acesso e sai", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = randomUUID() + "@example.test";
  const firstPassword = randomUUID();
  const nextPassword = randomUUID();
  const second = await browser.newContext({ baseURL });
  const otherDevice = await second.newPage();
  await page.setViewportSize({ width: 375, height: 812 });
  try {
    await page.goto("/conta/login/");
    await checkPage(page, "Entrar");
    await expect(page.locator("header").getByRole("link", { name: "Curso Público" })).toBeVisible();
    // Um campo embaixo do outro, também no computador.
    await page.setViewportSize({ width: 1280, height: 800 });
    const top = (label) => page.getByLabel(label, { exact: true }).first().boundingBox();
    expect((await top("Senha")).y).toBeGreaterThan((await top("E-mail")).y);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("link", { name: "Criar conta" }).click();
    await checkPage(page, "Criar conta");
    // "Pular para o conteúdo" leva o teclado direto ao formulário.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("E-mail")).toBeFocused();
    await page.keyboard.type(email);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toContainText("enviaremos");
    const activation = await messageLink(
      email,
      "Confirme sua conta no Curso Público",
    );
    await page.goto(activation.href);
    await checkPage(page, "Confirmar conta");
    await page.getByLabel("Senha", { exact: true }).fill(firstPassword);
    await page.getByRole("button", { name: "Confirmar conta" }).press("Enter");
    await expect(page.getByRole("status")).toContainText("Conta confirmada");
    await enter(page, email, firstPassword);
    await checkPage(page, "Minha conta");
    await page.goto("/admin/");
    await expect(page).toHaveURL(/\/admin\/login\/$/);
    await page.goto("/cursos/introducao-a-programacao-com-python/");
    await page.locator('#app[data-ready="true"]').waitFor();
    await page
      .getByRole("button", { name: "Salvar nos favoritos", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Remover dos favoritos", exact: true }),
    ).toBeVisible();
    await enter(otherDevice, email, firstPassword);
    await otherDevice.goto("/favoritos/");
    await expect(otherDevice.locator("article.course")).toHaveCount(1);
    await otherDevice.goto("/como-funciona/");
    await expect(otherDevice.getByRole("link", { name: "Favoritos 1", exact: true })).toBeVisible();

    await page.goto("/conta/login/");
    await page.getByRole("link", { name: "Esqueci minha senha" }).click();
    await checkPage(page, "Recuperar acesso");
    await page.getByLabel("E-mail").fill(email);
    await page.getByRole("button", { name: "Solicitar link" }).press("Enter");
    await expect(page.getByRole("status")).toContainText("instruções");
    const reset = await messageLink(
      email,
      "Redefinir sua senha no Curso Público",
    );
    await page.goto(reset.href);
    await checkPage(page, "Redefinir senha");
    await page.getByLabel("Nova senha").fill(nextPassword);
    await page.getByRole("button", { name: "Redefinir senha" }).press("Enter");
    await expect(page.getByRole("status")).toContainText("Senha atualizada");
    await otherDevice.goto("/conta/");
    await expect(otherDevice).toHaveURL(/\/conta\/login\/$/);
    await enter(page, email, nextPassword);
    await page.getByRole("button", { name: "Sair" }).press("Enter");
    await expect(page).toHaveURL(/\/conta\/login\/$/);
    await page.goto("/conta/");
    await expect(page).toHaveURL(/\/conta\/login\/$/);
  } finally {
    await second.close();
  }
});

test("APIs do perfil protegem dados, revogam outras sessões e confirmam troca de e-mail", async ({ playwright, baseURL }) => {
  const origin = new URL(baseURL).origin;
  const first = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: origin } });
  const second = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: origin } });
  const outsider = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Origin: origin } });
  const password = randomUUID();
  const email = randomUUID() + "@example.test";
  const nextEmail = randomUUID() + "@example.test";
  const otherEmail = randomUUID() + "@example.test";
  const profileRoute = "/api/conta/perfil/";
  const sessionsRoute = "/api/conta/sessoes/";
  const privacyRoute = "/api/conta/privacidade/";
  const contactRoute = "/api/conta/contato/";
  async function register(client, address, name) {
    expect((await client.post("/api/conta/cadastro/", { data: { email: address } })).ok()).toBe(true);
    const activation = await messageLink(address, "Confirme sua conta no Curso Público");
    const token = new URLSearchParams(activation.hash.slice(1)).get("token");
    expect((await client.post("/api/conta/confirmar/", { data: { token, password, name } })).ok()).toBe(true);
  }
  async function login(client, address) {
    return client.post("/api/conta/login/", { data: { email: address, password } });
  }
  try {
    expect((await outsider.get(profileRoute)).status()).toBe(401);
    await register(first, email, "Primeiro titular");
    await register(outsider, otherEmail, "Outro titular");
    expect((await login(first, email)).ok()).toBe(true);
    expect((await login(second, email)).ok()).toBe(true);
    expect((await login(outsider, otherEmail)).ok()).toBe(true);
    const profile = await first.get(profileRoute);
    expect(profile.headers()["cache-control"]).toContain("no-store");
    const { csrf } = await profile.json();
    expect((await first.patch(profileRoute, { data: { name: "Sem CSRF" } })).status()).toBe(400);
    expect((await first.patch(profileRoute, { headers: { Origin: "https://example.test" }, data: { csrf, name: "Terceiro" } })).status()).toBe(403);
    const changed = await first.patch(profileRoute, { data: {
      csrf, name: "Nome atualizado", alertPreferences: { areas: ["Tecnologia", "Tecnologia"], modalities: ["ONLINE"] },
    } });
    expect((await changed.json()).profile).toMatchObject({ name: "Nome atualizado", alertPreferences: { areas: ["Tecnologia"], modalities: ["ONLINE"] } });
    expect((await (await outsider.get(profileRoute)).json()).profile.name).toBe("Outro titular");

    const { sessions } = await (await first.get(sessionsRoute)).json();
    const otherSession = sessions.find(({ current }) => !current);
    const outsiderId = (await (await outsider.get(sessionsRoute)).json()).sessions[0].id;
    expect((await first.post(sessionsRoute, { data: { csrf, sessionId: outsiderId } })).status()).toBe(404);
    expect((await first.post(sessionsRoute, { data: { csrf, sessionId: otherSession.id } })).ok()).toBe(true);
    expect((await second.get(profileRoute)).status()).toBe(401);
    expect((await login(second, email)).ok()).toBe(true);
    const secondCsrf = (await (await second.get(profileRoute)).json()).csrf;

    const erase = await first.post(privacyRoute, { data: { csrf, kind: "DELETE" } });
    expect(erase.status()).toBe(202);
    const repeated = await first.post(privacyRoute, { data: { csrf, kind: "DELETE" } });
    expect(await repeated.json()).toEqual(await erase.json());
    expect((await (await outsider.get(privacyRoute)).json()).requests).toEqual([]);
    const exported = await first.post(privacyRoute + "exportar/", { data: { csrf } });
    expect(exported.headers()["content-disposition"]).toContain("attachment");
    const exportData = await exported.json();
    expect(exportData.account).toMatchObject({ email, displayName: "Nome atualizado" });
    expect(JSON.stringify(exportData)).not.toMatch(/passwordHash|tokenHash|Outro titular/);

    const busy = await first.post(contactRoute, { data: { csrf, action: "start", channel: "email", destination: otherEmail, password } });
    expect(busy.status()).toBe(409);
    const started = await first.post(contactRoute, { data: { csrf, action: "start", channel: "email", destination: nextEmail, password } });
    expect(started.status()).toBe(202);
    const mail = await findMessage(nextEmail, "Confirme seu novo e-mail no Curso Público");
    const code = mail.text.split(" ").at(-1);
    expect((await second.post(contactRoute, { data: { csrf: secondCsrf, action: "confirm", code } })).status()).toBe(400);
    expect((await first.post(contactRoute, { data: { csrf, action: "confirm", code } })).ok()).toBe(true);
    expect((await first.get(profileRoute)).status()).toBe(401);
    expect((await second.get(profileRoute)).status()).toBe(401);
    expect((await login(first, email)).status()).toBe(401);
    expect((await login(first, nextEmail)).ok()).toBe(true);
    expect((await (await first.get(profileRoute)).json()).profile.email).toBe(nextEmail);
  } finally {
    await Promise.all([first.dispose(), second.dispose(), outsider.dispose()]);
  }
});

test("área da conta funciona em tela estreita e permite editar, revogar, confirmar contato e baixar dados", async ({ page, browser, baseURL }) => {
  const email = randomUUID() + "@example.test";
  const newEmail = randomUUID() + "@example.test";
  const password = randomUUID();
  const origin = new URL(baseURL).origin;
  const second = await browser.newContext({ baseURL });
  await page.setViewportSize({ width: 320, height: 800 });

  try {
    await page.goto("/conta/seguranca/");
    await expect(page).toHaveURL(/\/conta\/login\/$/);
    const register = await page.request.post("/api/conta/cadastro/", { headers: { Origin: origin }, data: { email } });
    expect(register.ok()).toBe(true);
    const link = await messageLink(email, "Confirme sua conta no Curso Público");
    const token = new URLSearchParams(link.hash.slice(1)).get("token");
    const activate = await page.request.post("/api/conta/confirmar/", { headers: { Origin: origin }, data: { token, password, name: "" } });
    expect(activate.ok()).toBe(true);

    await enter(page, email, password);
    await checkPage(page, "Minha conta");
    await expect(page.getByRole("link", { name: "Ver meus favoritos" })).toBeVisible();
    await page.getByRole("link", { name: "Pular para o conteúdo" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();

    await page.getByRole("link", { name: "Preferências de alertas" }).click();
    await checkPage(page, "Perfil");
    await expect(page.getByRole("link", { name: "Perfil", exact: true })).toHaveAttribute("aria-current", "page");
    const name = page.getByLabel(/Nome.*opcional/);
    const areas = page.getByLabel("Áreas de interesse");
    await expect(name).toHaveValue("");
    await name.fill("Pessoa de teste");
    await areas.fill("a".repeat(101));
    await page.getByRole("button", { name: "Salvar perfil" }).press("Enter");
    await expect(areas).toBeFocused();
    await expect(areas).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByRole("status").filter({ hasText: "Informe até 12 áreas" })).toBeVisible();
    await areas.fill("Tecnologia\nEducação");
    await page.getByRole("checkbox", { name: "On-line" }).check();
    const lostNetwork = "**/api/conta/perfil/";
    await page.route(lostNetwork, (route) => route.abort());
    await page.getByRole("button", { name: "Salvar perfil" }).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Não foi possível concluir" })).toBeFocused();
    await expect(areas).toHaveValue("Tecnologia\nEducação");
    await page.unroute(lostNetwork);
    await page.getByRole("button", { name: "Salvar perfil" }).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Perfil salvo" })).toBeFocused();
    const profileResponse = await page.reload();
    expect(profileResponse.headers()["cache-control"]).toContain("no-store");
    expect(profileResponse.headers()["x-robots-tag"]).toContain("noindex");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex.*nofollow/);
    await expect(name).toHaveValue("Pessoa de teste");
    await expect(areas).toHaveValue("Tecnologia\nEducação");
    await expect(page.getByRole("checkbox", { name: "On-line" })).toBeChecked();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => { document.documentElement.style.zoom = "2"; });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => { document.documentElement.style.zoom = ""; });
    await page.setViewportSize({ width: 320, height: 800 });

    const other = await second.newPage();
    await enter(other, email, password);
    await page.getByRole("link", { name: "Segurança", exact: true }).click();
    await checkPage(page, "Segurança");
    await expect(page.getByText("Nenhum telefone verificado")).toBeVisible();
    await expect(page.getByText("Outra sessão", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Encerrar outras sessões" }).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Sessões selecionadas encerradas" })).toBeFocused();
    await expect(page.getByText("Outra sessão", { exact: true })).toHaveCount(0);
    await other.goto("/conta/privacidade/");
    await expect(other).toHaveURL(/\/conta\/login\/$/);

    await page.getByLabel("Novo e-mail").fill(newEmail);
    const passwordField = page.getByLabel("Senha atual");
    await passwordField.fill("senha incorreta");
    await page.getByRole("button", { name: "Enviar confirmação" }).press("Enter");
    await expect(passwordField).toBeFocused();
    await expect(passwordField).toHaveAttribute("aria-invalid", "true");
    await passwordField.fill(password);
    await page.getByRole("button", { name: "Enviar confirmação" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Confirme a alteração" })).toBeFocused();
    await page.reload();
    const confirmation = page.getByLabel("Código de confirmação");
    await expect(confirmation).toBeVisible();
    await confirmation.fill("b".repeat(64));
    await page.getByRole("button", { name: "Confirmar código" }).press("Enter");
    await expect(confirmation).toBeFocused();
    await expect(confirmation).toHaveAttribute("aria-invalid", "true");
    const mail = await findMessage(newEmail, "Confirme seu novo e-mail no Curso Público");
    await confirmation.fill(mail.text.split(" ").at(-1));
    await page.getByRole("button", { name: "Confirmar código" }).press("Enter");
    await expect(page).toHaveURL(/\/conta\/login\/\?contato=atualizado$/);
    await expect(page.getByText("Contato atualizado. Entre novamente para continuar.", { exact: true })).toBeVisible();
    await enter(page, newEmail, password);

    await page.getByRole("link", { name: "Privacidade", exact: true }).click();
    await checkPage(page, "Privacidade");
    await expect(page.getByText("Você ainda não tem solicitações registradas.")).toBeVisible();
    const downloaded = page.waitForEvent("download");
    await page.getByRole("button", { name: "Baixar meus dados em JSON" }).press("Enter");
    const file = await downloaded;
    expect(file.suggestedFilename()).toBe("curso-publico-conta.json");
    const content = JSON.parse(await readFile(await file.path(), "utf8"));
    expect(content.account).toMatchObject({ email: newEmail, displayName: "Pessoa de teste" });
    expect(JSON.stringify(content)).not.toMatch(/passwordHash|tokenHash/);
    await expect(page.getByRole("status").filter({ hasText: "arquivo JSON está pronto" })).toBeFocused();

    await page.getByText("Preparar pedido de exclusão", { exact: true }).press("Enter");
    const consent = page.getByRole("checkbox", { name: /Confirmo que quero solicitar/ });
    await consent.waitFor();
    await page.getByRole("button", { name: "Registrar pedido de exclusão" }).press("Enter");
    await expect(consent).toBeFocused();
    await consent.check();
    await page.getByRole("button", { name: "Registrar pedido de exclusão" }).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Pedido de exclusão registrado" })).toBeFocused();
    await page.reload();
    await expect(page.getByText(/Pedido já registrado/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pedido de exclusão", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Sair", exact: true }).press("Enter");
    await expect(page).toHaveURL(/\/conta\/login\/$/);
  } finally {
    await second.close();
  }
});
