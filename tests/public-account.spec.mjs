import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

async function messageLink(email, subject) {
  const dir = process.env.LOCAL_MAIL_DIR || ".local-mail";
  for (const entry of await readdir(dir)) {
    const mail = JSON.parse(await readFile(join(dir, entry), "utf8"));
    if (mail.to === email && mail.subject === subject)
      return new URL(mail.text.split(" ").at(-1));
  }
  throw Error("A mensagem de teste esperada não chegou à caixa local.");
}

async function checkPage(page, title) {
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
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
    await page.getByRole("link", { name: "Criar conta" }).click();
    await checkPage(page, "Criar conta");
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
