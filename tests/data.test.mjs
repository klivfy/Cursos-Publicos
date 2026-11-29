import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { matches } from "../public/js/catalog.js";
import { editorial } from "../public/js/pages.js";
import { privacyNotice } from "../public/js/privacy.js";
import { shell } from "../public/js/shell.js";
const data = JSON.parse(
  readFileSync(new URL("../public/cursos.json", import.meta.url)),
);
test("24 slugs únicos e seis situações", () => {
  assert.equal(data.length, 24);
  assert.equal(new Set(data.map((c) => c.slug)).size, 24);
  assert.equal(new Set(data.map((c) => c.status)).size, 6);
});
test("sorteio não corresponde ao filtro sem seleção", () => {
  for (const c of data.filter((c) => c.entry === "Seleção por sorteio"))
    assert.equal(matches(c, "entry", "Sem seleção"), false);
});
test("inscrições abertas excluem encerrados e futuros", () => {
  for (const status of ["Encerrado", "Abre em breve", "Informação a confirmar"])
    assert.equal(matches({ status }, "status", "Inscrições abertas"), false);
});
test("canais da Klivfy só aparecem conforme sua ativação", () => {
  const support = /href="https:\/\/klivfy\.com\/pt-BR\/suporte"/;
  const mail = /href="mailto:contato@klivfy\.com"/;
  const inactive = { showDemoContact: false };
  const active = {
    ...inactive,
    institutionalContactEnabled: true,
    supportEnabled: true,
  };
  const footer = shell("termos", [], "", "production");
  assert.match(footer, /68\.027\.889\/0001-34/);
  assert.doesNotMatch(footer, support);
  assert.match(shell("termos", [], "", "production", true), support);

  const institutionalPage = editorial("para-instituicoes", [], false, inactive);
  assert.doesNotMatch(institutionalPage, mail);
  assert.doesNotMatch(institutionalPage, /data-form="contato"/);
  const enabledPage = editorial("para-instituicoes", [], false, active);
  assert.match(enabledPage, mail);
  assert.match(enabledPage, support);
  assert.doesNotMatch(enabledPage, /data-form="contato"/);
  assert.doesNotMatch(
    privacyNotice(null, false, null, {
      ...inactive,
      alertsEnabled: false,
    }),
    /mailto:|formulário institucional de demonstração/,
  );
});
