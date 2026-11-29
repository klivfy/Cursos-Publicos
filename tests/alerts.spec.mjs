import { test, expect } from "@playwright/test";
import { readdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { demoConsentVersion } from "../public/js/privacy.js";
test("confirmação e cancelamento na caixa local, sem entrega externa", async ({
  page,
  request,
}) => {
  const email = "e2e-" + randomUUID() + "@example.test";
  const response = await request.post("/api/alerts/", {
    headers: { origin: process.env.BASE_URL || "http://127.0.0.1:3000" },
    data: {
      email,
      consent: true,
      consentVersion: demoConsentVersion,
      frequency: "WEEKLY",
      filters: { theme: "tecnologia", mode: "On-line", state: "SP" },
    },
  });
  expect(response.status()).toBe(202);
  const dir = process.env.LOCAL_MAIL_DIR || ".local-mail";
  const messages = await Promise.all(
    (await readdir(dir)).map(async (f) =>
      JSON.parse(await readFile(dir + "/" + f, "utf8")),
    ),
  );
  const mail = messages.find((m) => m.to === email);
  expect(mail).toBeTruthy();
  const urls = mail.text.match(/https?:\/\/[^\s]+/g);
  expect(urls).toHaveLength(2);
  for (const link of urls) {
    expect(new URL(link).search).toBe("");
    expect(new URL(link).hash).toMatch(/^#token=[a-f0-9]{64}$/);
  }
  await page.goto(urls[0]);
  await page.getByRole("button", { name: "Confirmar e-mail no teste" }).click();
  await expect(page.getByRole("status")).toContainText("E-mail confirmado");
  await page.goto(urls[1]);
  await page.getByRole("button", { name: "Cancelar meu alerta" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Cancelamento registrado",
  );
});
